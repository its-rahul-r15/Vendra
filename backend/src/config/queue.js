'use strict';

/**
 * No-op mock queues — replaces BullMQ/Redis queues.
 * Jobs are fire-and-forget in process (or simply ignored).
 * When you add Redis back later, restore BullMQ here.
 */

const logger = require('./logger');

function createMockQueue(name) {
  return {
    name,
    add: async () => ({ id: 'mock' }),
    addBulk: async () => [],
    getJobs: async () => [],
    close: async () => {},
    on: () => {},
    once: () => {},
    emit: () => {},
  };
}

logger.info('[Queues] Using no-op mock queues (no Redis required)');

const notificationQueue = createMockQueue('notifications');
const emailQueue        = createMockQueue('emails');
const smsQueue          = createMockQueue('sms');
const analyticsQueue    = createMockQueue('analytics');
const couponExpiryQueue = createMockQueue('coupon-expiry');
const payoutQueue       = createMockQueue('payouts');
const slaQueue          = createMockQueue('sla-timers');
const refundQueue       = createMockQueue('refunds');

async function closeAllQueues() {
  // nothing to close
}

module.exports = {
  notificationQueue,
  emailQueue,
  smsQueue,
  analyticsQueue,
  couponExpiryQueue,
  payoutQueue,
  slaQueue,
  refundQueue,
  closeAllQueues,
};
