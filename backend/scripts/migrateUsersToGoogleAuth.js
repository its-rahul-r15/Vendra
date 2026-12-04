'use strict';

/**
 * Safe Migration Script: Transition Existing Users to Firebase Google Auth
 *
 * Usage:
 *   node scripts/migrateUsersToGoogleAuth.js            (Dry-run audit only)
 *   node scripts/migrateUsersToGoogleAuth.js --apply    (Normalize emails, unset passwordHash)
 */

require('dotenv').config();
const mongoose = require('mongoose');
const db = require('../src/config/db');
const User = require('../src/modules/users/user.model');

async function run() {
  const apply = process.argv.includes('--apply');
  console.log(`[Migration] Mode: ${apply ? 'APPLY' : 'DRY-RUN'}`);

  await db.connect();

  const allUsers = await User.find({}).select('+passwordHash').lean();
  const missingEmail = [];
  const emailGroups = new Map();
  let withPasswordHash = 0;
  let normalizedCount = 0;

  for (const user of allUsers) {
    if (user.passwordHash) withPasswordHash += 1;

    if (!user.email || !String(user.email).trim()) {
      missingEmail.push({
        id: String(user._id),
        name: user.name,
        phone: user.phone || null,
        role: user.role,
        isActive: user.isActive,
      });
      continue;
    }

    const lower = String(user.email).trim().toLowerCase();
    if (!emailGroups.has(lower)) emailGroups.set(lower, []);
    emailGroups.get(lower).push(user);

    if (user.email !== lower) {
      normalizedCount += 1;
      if (apply) {
        await User.updateOne({ _id: user._id }, { $set: { email: lower } });
      }
    }
  }

  const duplicates = [];
  for (const [email, list] of emailGroups.entries()) {
    if (list.length > 1) {
      duplicates.push({
        email,
        accounts: list.map((u) => ({ id: String(u._id), role: u.role, googleId: u.googleId || null })),
      });
    }
  }

  console.log(`[Migration] Total users scanned: ${allUsers.length}`);
  console.log(`[Migration] Users with legacy passwordHash: ${withPasswordHash}`);
  console.log(`[Migration] Emails needing lowercase normalization: ${normalizedCount}`);
  console.log(`[Migration] Users missing email (phone-only / manual recovery needed): ${missingEmail.length}`);
  if (missingEmail.length > 0) {
    console.table(missingEmail.slice(0, 25));
  }
  console.log(`[Migration] Duplicate case-insensitive emails: ${duplicates.length}`);
  if (duplicates.length > 0) {
    console.log(JSON.stringify(duplicates, null, 2));
  }

  if (apply) {
    const unsetRes = await User.collection.updateMany(
      { passwordHash: { $exists: true } },
      { $unset: { passwordHash: '' } }
    );
    console.log(`[Migration] Removed passwordHash from ${unsetRes.modifiedCount} user records.`);
  } else {
    console.log('[Migration] Dry-run complete. Re-run with --apply when ready to strip passwordHash.');
  }

  await db.disconnect();
  process.exit(0);
}

run().catch((err) => {
  console.error('[Migration] Failed:', err);
  mongoose.disconnect().finally(() => process.exit(1));
});
