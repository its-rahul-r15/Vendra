'use strict';

const VendorListing = require('../catalog/vendorListing.model');
const InventoryMovement = require('./inventoryMovement.model');
const { BusinessError } = require('../../common/errors');
const ERROR_CODES = require('../../common/constants/errorCodes');
const logger = require('../../config/logger');

class InventoryService {
  /**
   * Atomically reserve stock for multiple items in a single checkout session
   * @param {Array<{ listingId: string, quantity: number }>} items
   * @param {string} orderId
   * @param {object} actor
   */
  async reserveStock(items, orderId = null, actor = null) {
    const reservedItems = [];

    try {
      for (const item of items) {
        const { listingId, quantity, variantName = null } = item;
        const listing = await VendorListing.findById(listingId);

        if (!listing) {
          throw new BusinessError(`Listing not found: ${listingId}`, ERROR_CODES.NOT_FOUND);
        }

        if (!listing.isAvailable) {
          throw new BusinessError(`Item is not available: ${listingId}`, ERROR_CODES.ITEM_UNAVAILABLE);
        }

        // Only enforce stock check if tracking is enabled
        if (listing.stock?.track) {
          const matchedVariant = variantName && Array.isArray(listing.variants)
            ? listing.variants.find((v) => String(v.name).toLowerCase() === String(variantName).toLowerCase())
            : null;

          let updated = null;
          if (matchedVariant) {
            updated = await VendorListing.findOneAndUpdate(
              {
                _id: listingId,
                'stock.track': true,
                'stock.available': { $gte: quantity },
                variants: { $elemMatch: { _id: matchedVariant._id, stock: { $gte: quantity } } },
              },
              {
                $inc: {
                  'stock.available': -quantity,
                  'stock.reserved': quantity,
                  'variants.$.stock': -quantity,
                },
              },
              { new: true }
            );
          } else {
            updated = await VendorListing.findOneAndUpdate(
              {
                _id: listingId,
                'stock.track': true,
                'stock.available': { $gte: quantity },
              },
              {
                $inc: {
                  'stock.available': -quantity,
                  'stock.reserved': quantity,
                },
              },
              { new: true }
            );
          }

          if (!updated) {
            throw new BusinessError(
              `Insufficient stock for item: ${listingId}${matchedVariant ? ` (${matchedVariant.name})` : ''}`,
              ERROR_CODES.OUT_OF_STOCK,
              400,
              { listingId, variantName: matchedVariant?.name, requestedQuantity: quantity }
            );
          }

          reservedItems.push({
            listingId,
            quantity,
            vendorId: listing.vendorId,
            variantName: matchedVariant?.name || null,
          });

          // Record movement
          await InventoryMovement.create({
            listingId,
            vendorId: listing.vendorId,
            delta: -quantity,
            reason: 'ORDER_RESERVED',
            orderId,
            actor: actor ? { id: actor.id, role: actor.role } : null,
            snapshot: {
              availableBefore: updated.stock.available + quantity,
              availableAfter: updated.stock.available,
              reservedBefore: updated.stock.reserved - quantity,
              reservedAfter: updated.stock.reserved,
            },
          });
        }
      }

      return { success: true, reservedItems };
    } catch (err) {
      // Rollback any items already reserved in this loop
      logger.warn('[Inventory] Stock reservation failed, rolling back', { err: err.message });
      for (const res of reservedItems) {
        if (res.variantName) {
          await VendorListing.findOneAndUpdate(
            { _id: res.listingId, 'variants.name': res.variantName },
            {
              $inc: {
                'stock.available': res.quantity,
                'stock.reserved': -res.quantity,
                'variants.$.stock': res.quantity,
              },
            }
          );
        } else {
          await VendorListing.findByIdAndUpdate(res.listingId, {
            $inc: {
              'stock.available': res.quantity,
              'stock.reserved': -res.quantity,
            },
          });
        }
      }
      throw err;
    }
  }

  /**
   * Commit reservation upon successful payment capture
   */
  async commitReservation(items, orderId = null, actor = null) {
    for (const item of items) {
      const { listingId, quantity } = item;
      const listing = await VendorListing.findById(listingId);
      if (!listing || !listing.stock?.track) continue;

      const decReserved = Math.min(listing.stock.reserved || 0, quantity);
      const updated = decReserved > 0
        ? await VendorListing.findByIdAndUpdate(
            listingId,
            { $inc: { 'stock.reserved': -decReserved } },
            { new: true }
          )
        : listing;

      await InventoryMovement.create({
        listingId,
        vendorId: listing.vendorId,
        delta: -quantity,
        reason: 'ORDER_COMMITTED',
        orderId,
        actor: actor ? { id: actor.id, role: actor.role } : null,
      });

      if (updated && updated.stock.available <= (updated.stock.reorderLevel ?? 5)) {
        try {
          const Vendor = require('../vendors/vendor.model');
          const Notification = require('../notifications/notification.model');
          const CatalogItem = require('../catalog/catalogItem.model');
          const [vendor, itemDoc] = await Promise.all([
            Vendor.findById(listing.vendorId).select('ownerId').lean(),
            CatalogItem.findById(listing.itemId).select('name').lean(),
          ]);
          if (vendor?.ownerId) {
            await Notification.create({
              user: vendor.ownerId,
              title: 'Low Stock Alert',
              body: `"${itemDoc?.name || 'Product'}" is running low (${updated.stock.available} remaining).`,
              type: 'low_stock',
              data: { listingId: String(listing._id), available: String(updated.stock.available) },
            });
          }
        } catch {
          // non-blocking low stock alert
        }
      }
    }
  }

  /**
   * Release reserved stock on order timeout, cancellation, or payment failure
   */
  async releaseReservation(items, orderId = null, actor = null, reason = 'ORDER_RELEASED') {
    for (const item of items) {
      const { listingId, quantity, variantName = null } = item;
      const listing = await VendorListing.findById(listingId);
      if (!listing || !listing.stock?.track) continue;

      const decReserved = Math.min(listing.stock.reserved || 0, quantity);
      const matchedVariant = variantName && Array.isArray(listing.variants)
        ? listing.variants.find((v) => String(v.name).toLowerCase() === String(variantName).toLowerCase())
        : null;

      if (matchedVariant) {
        await VendorListing.findOneAndUpdate(
          { _id: listingId, 'variants._id': matchedVariant._id },
          {
            $inc: {
              'stock.available': quantity,
              'variants.$.stock': quantity,
              ...(decReserved > 0 ? { 'stock.reserved': -decReserved } : {}),
            },
          }
        );
      } else {
        await VendorListing.findByIdAndUpdate(listingId, {
          $inc: {
            'stock.available': quantity,
            ...(decReserved > 0 ? { 'stock.reserved': -decReserved } : {}),
          },
        });
      }

      await InventoryMovement.create({
        listingId,
        vendorId: listing.vendorId,
        delta: quantity,
        reason,
        orderId,
        actor: actor ? { id: actor.id, role: actor.role } : null,
      });
    }
  }

  /**
   * Adjust stock manually by Admin or Merchant
   */
  async adjustStock({ listingId, available, actor, reason = 'ADMIN_SET' }) {
    const listing = await VendorListing.findById(listingId);
    if (!listing) throw new BusinessError('Listing not found', ERROR_CODES.NOT_FOUND);

    const prevAvailable = listing.stock.available;
    const delta = available - prevAvailable;

    listing.stock.available = available;
    listing.stock.track = true;
    await listing.save();

    await InventoryMovement.create({
      listingId,
      vendorId: listing.vendorId,
      delta,
      reason,
      actor: { id: actor.id, role: actor.role },
      snapshot: {
        availableBefore: prevAvailable,
        availableAfter: available,
        reservedBefore: listing.stock.reserved,
        reservedAfter: listing.stock.reserved,
      },
    });

    return listing;
  }
}

module.exports = new InventoryService();
