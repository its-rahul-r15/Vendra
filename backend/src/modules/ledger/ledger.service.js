'use strict';

const LedgerEntry = require('./ledgerEntry.model');
const Settlement = require('./settlement.model');
const Vendor = require('../vendors/vendor.model');

class LedgerService {
  /**
   * Record double-entry financial impact of a delivered order (idempotent per orderId)
   */
  async recordOrderDelivered(order) {
    if (!order?._id) return null;
    const vendorId = order.vendorId || order.restaurant;
    if (!vendorId) return null;

    const existing = await LedgerEntry.exists({ orderId: order._id, type: 'ORDER_REVENUE' });
    if (existing) return null;

    const pricing = order.pricing || {};
    const itemsPaise =
      Number(pricing.itemsPaise) ||
      (Number(order.subtotal) ? Math.round(Number(order.subtotal) * 100) : 0);
    const totalPaise =
      Number(pricing.totalPaise) ||
      (Number(order.totalAmount) ? Math.round(Number(order.totalAmount) * 100) : itemsPaise);
    const deliveryPaise =
      Number(pricing.deliveryPaise) ||
      (Number(order.deliveryFee) ? Math.round(Number(order.deliveryFee) * 100) : 0);

    let commissionPaise = Number(pricing.commissionPaise) || 0;
    if (!commissionPaise && itemsPaise > 0) {
      const vendor = await Vendor.findById(vendorId).select('commission').lean();
      const pct = vendor?.commission?.percent ?? 15;
      const flat = vendor?.commission?.flatPaise ?? 0;
      commissionPaise = Math.round((itemsPaise * pct) / 100) + flat;
    }
    const vendorPayablePaise = Math.max(0, itemsPaise - commissionPaise);

    const entries = [
      {
        account: 'PLATFORM_CASH',
        type: 'ORDER_REVENUE',
        creditPaise: totalPaise,
        orderId: order._id,
        vendorId,
        description: `Order ${order.orderNumber || order._id} delivered`,
      },
      {
        account: 'VENDOR_PAYABLE',
        type: 'ORDER_REVENUE',
        creditPaise: vendorPayablePaise,
        orderId: order._id,
        vendorId,
        description: `Net vendor earnings for order ${order.orderNumber || order._id}`,
      },
      {
        account: 'PLATFORM_COMMISSION',
        type: 'COMMISSION',
        creditPaise: commissionPaise,
        orderId: order._id,
        vendorId,
        description: `Platform commission for order ${order.orderNumber || order._id}`,
      },
    ];

    if (order.delivery?.riderId && deliveryPaise > 0) {
      entries.push({
        account: 'RIDER_PAYABLE',
        type: 'DELIVERY_FEE',
        creditPaise: deliveryPaise,
        orderId: order._id,
        riderId: order.delivery.riderId,
      });
    }

    await LedgerEntry.insertMany(entries);
    return { itemsPaise, commissionPaise, vendorPayablePaise };
  }

  async recordOrderRefund(order, amountPaise) {
    if (!order?._id || !amountPaise) return null;
    const vendorId = order.vendorId || order.restaurant;
    if (!vendorId) return null;

    await LedgerEntry.create({
      account: 'VENDOR_PAYABLE',
      type: 'REFUND',
      debitPaise: Number(amountPaise),
      creditPaise: 0,
      orderId: order._id,
      vendorId,
      description: `Refund deducted for order ${order.orderNumber || order._id}`,
    });
    return true;
  }

  async getVendorBalance(vendorId) {
    const entries = await LedgerEntry.find({
      vendorId,
      account: 'VENDOR_PAYABLE',
    }).lean();
    const balancePaise = entries.reduce((acc, curr) => acc + (curr.creditPaise || 0) - (curr.debitPaise || 0), 0);
    return { vendorId, balancePaise };
  }

  async getVendorSettlements(vendorId, { page = 1, limit = 20 } = {}) {
    const skip = (page - 1) * limit;
    const [settlements, total] = await Promise.all([
      Settlement.find({ vendorId }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Settlement.countDocuments({ vendorId }),
    ]);
    return { settlements, total, page, limit, totalPages: Math.ceil(total / limit) };
  }
}

module.exports = new LedgerService();
