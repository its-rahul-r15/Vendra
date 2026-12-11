'use strict';

const LedgerEntry = require('./ledgerEntry.model');
const Settlement = require('./settlement.model');
const Vendor = require('../vendors/vendor.model');
const FeeConfig = require('../admin/feeConfig.model');
const { BusinessError, NotFoundError } = require('../../common/errors');
const ERROR_CODES = require('../../common/constants/errorCodes');

class LedgerService {
  async getDefaultCommissionConfig() {
    const feeConfig = await FeeConfig.findOne({ key: 'GLOBAL_FEES' }).lean().catch(() => null);
    return {
      percent: feeConfig?.defaultCommissionPercent ?? 15,
      flatPaise: feeConfig?.defaultCommissionFlatPaise ?? 0,
      minPayoutPaise: feeConfig?.minPayoutPaise ?? 10000,
    };
  }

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
      const [vendor, defaults] = await Promise.all([
        Vendor.findById(vendorId).select('commission').lean(),
        this.getDefaultCommissionConfig(),
      ]);
      const pct = vendor?.commission?.percent ?? defaults.percent;
      const flat = vendor?.commission?.flatPaise ?? defaults.flatPaise;
      commissionPaise = Math.round((itemsPaise * pct) / 100) + flat;
    }
    const discountPaise = Number(pricing.discountPaise) || 0;
    const vendorPayablePaise = Math.max(0, itemsPaise - discountPaise - commissionPaise);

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
    const [entries, pendingSettlementAgg] = await Promise.all([
      LedgerEntry.find({ vendorId, account: 'VENDOR_PAYABLE' }).lean(),
      Settlement.aggregate([
        { $match: { vendorId, status: { $in: ['REQUESTED', 'DRAFT', 'APPROVED'] } } },
        { $group: { _id: null, total: { $sum: '$netPayablePaise' } } },
      ]),
    ]);
    const ledgerBalancePaise = entries.reduce(
      (acc, curr) => acc + (curr.creditPaise || 0) - (curr.debitPaise || 0),
      0
    );
    const reservedForPendingPayoutsPaise = pendingSettlementAgg[0]?.total || 0;
    const availableForPayoutPaise = Math.max(0, ledgerBalancePaise - reservedForPendingPayoutsPaise);
    return {
      vendorId,
      balancePaise: ledgerBalancePaise,
      reservedForPendingPayoutsPaise,
      availableForPayoutPaise,
    };
  }

  async getVendorSettlements(vendorId, { page = 1, limit = 20 } = {}) {
    const skip = (page - 1) * limit;
    const [settlements, total] = await Promise.all([
      Settlement.find({ vendorId }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Settlement.countDocuments({ vendorId }),
    ]);
    return { settlements, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async requestSellerPayout(vendor, { amountPaise, payoutMethod = 'BANK_TRANSFER', notes = '' }, actor) {
    const hasBank = Boolean(vendor.kyc?.bankAccountLast4 && vendor.kyc?.bankIfsc);
    const hasUpi = Boolean(vendor.kyc?.upiId);
    if (payoutMethod === 'UPI' && !hasUpi) {
      throw new BusinessError('Please configure your UPI ID in Store Settings before requesting a UPI payout', ERROR_CODES.VALIDATION_ERROR, 400);
    }
    if (payoutMethod === 'BANK_TRANSFER' && !hasBank) {
      throw new BusinessError('Please configure your bank account and IFSC in Store Settings before requesting a payout', ERROR_CODES.VALIDATION_ERROR, 400);
    }

    const [bal, defaults] = await Promise.all([
      this.getVendorBalance(vendor._id),
      this.getDefaultCommissionConfig(),
    ]);

    const requestedAmount = Number(amountPaise) || bal.availableForPayoutPaise;
    if (requestedAmount < defaults.minPayoutPaise) {
      throw new BusinessError(
        `Minimum payout amount is ₹${Math.round(defaults.minPayoutPaise / 100)}`,
        ERROR_CODES.VALIDATION_ERROR,
        400
      );
    }
    if (requestedAmount > bal.availableForPayoutPaise) {
      throw new BusinessError(
        `Requested amount exceeds available balance (₹${(bal.availableForPayoutPaise / 100).toFixed(2)})`,
        ERROR_CODES.VALIDATION_ERROR,
        400
      );
    }

    const settlement = await Settlement.create({
      vendorId: vendor._id,
      windowStart: new Date(),
      windowEnd: new Date(),
      grossSalesPaise: requestedAmount,
      commissionPaise: 0,
      refundsPaise: 0,
      netPayablePaise: requestedAmount,
      status: 'REQUESTED',
      requestedBy: actor.id,
      payoutMethod,
      bankSnapshot: {
        accountName: vendor.kyc?.bankAccountName || vendor.name,
        accountLast4: vendor.kyc?.bankAccountLast4 || '',
        ifsc: vendor.kyc?.bankIfsc || '',
      },
      notes: notes || 'Seller requested payout',
    });

    return settlement;
  }

  async listPayoutsAdmin({ status = 'all', vendorId = null, page = 1, limit = 20 } = {}) {
    const filter = {};
    if (status && status !== 'all') filter.status = String(status).toUpperCase();
    if (vendorId) filter.vendorId = vendorId;

    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (p - 1) * l;

    const [settlements, total] = await Promise.all([
      Settlement.find(filter)
        .populate('vendorId', 'name contact kyc commission')
        .populate('requestedBy', 'name email')
        .populate('approvedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(l)
        .lean(),
      Settlement.countDocuments(filter),
    ]);

    return { settlements, total, page: p, limit: l, totalPages: Math.max(1, Math.ceil(total / l)) };
  }

  async createPayoutAdmin(adminId, { vendorId, amountPaise, payoutMethod = 'BANK_TRANSFER', notes = '' }) {
    const vendor = await Vendor.findById(vendorId);
    if (!vendor) throw new NotFoundError('Seller not found');
    const bal = await this.getVendorBalance(vendor._id);
    const amount = Number(amountPaise) || bal.availableForPayoutPaise;
    if (amount <= 0) {
      throw new BusinessError('Payout amount must be greater than zero', ERROR_CODES.VALIDATION_ERROR, 400);
    }
    if (amount > bal.availableForPayoutPaise) {
      throw new BusinessError('Amount exceeds seller available balance', ERROR_CODES.VALIDATION_ERROR, 400);
    }

    return Settlement.create({
      vendorId: vendor._id,
      windowStart: new Date(),
      windowEnd: new Date(),
      grossSalesPaise: amount,
      commissionPaise: 0,
      refundsPaise: 0,
      netPayablePaise: amount,
      status: 'APPROVED',
      requestedBy: adminId,
      approvedBy: adminId,
      approvedAt: new Date(),
      payoutMethod,
      bankSnapshot: {
        accountName: vendor.kyc?.bankAccountName || vendor.name,
        accountLast4: vendor.kyc?.bankAccountLast4 || '',
        ifsc: vendor.kyc?.bankIfsc || '',
      },
      notes: notes || 'Admin initiated settlement',
    });
  }

  async approvePayoutAdmin(adminId, settlementId) {
    const settlement = await Settlement.findById(settlementId);
    if (!settlement) throw new NotFoundError('Payout settlement not found');
    if (!['REQUESTED', 'DRAFT'].includes(settlement.status)) {
      throw new BusinessError(`Cannot approve payout in ${settlement.status} status`, ERROR_CODES.VALIDATION_ERROR, 400);
    }
    settlement.status = 'APPROVED';
    settlement.approvedBy = adminId;
    settlement.approvedAt = new Date();
    await settlement.save();
    return settlement;
  }

  async rejectPayoutAdmin(adminId, settlementId, reason = 'Rejected by admin') {
    const settlement = await Settlement.findById(settlementId);
    if (!settlement) throw new NotFoundError('Payout settlement not found');
    if (!['REQUESTED', 'DRAFT', 'APPROVED'].includes(settlement.status)) {
      throw new BusinessError(`Cannot reject payout in ${settlement.status} status`, ERROR_CODES.VALIDATION_ERROR, 400);
    }
    settlement.status = 'REJECTED';
    settlement.rejectionReason = reason;
    settlement.approvedBy = adminId;
    settlement.approvedAt = new Date();
    await settlement.save();
    return settlement;
  }

  async markPayoutPaidAdmin(adminId, settlementId, { payoutTransactionId, payoutMethod, notes } = {}) {
    const settlement = await Settlement.findById(settlementId);
    if (!settlement) throw new NotFoundError('Payout settlement not found');
    if (settlement.status === 'PAID') return settlement;
    if (settlement.status === 'REJECTED') {
      throw new BusinessError('Cannot pay a rejected payout', ERROR_CODES.VALIDATION_ERROR, 400);
    }

    settlement.status = 'PAID';
    settlement.approvedBy = settlement.approvedBy || adminId;
    settlement.approvedAt = settlement.approvedAt || new Date();
    settlement.payoutTransactionId = payoutTransactionId || `UTR-${Date.now()}`;
    if (payoutMethod) settlement.payoutMethod = payoutMethod;
    if (notes) settlement.notes = notes;
    await settlement.save();

    const alreadyRecorded = await LedgerEntry.exists({ settlementId: settlement._id, type: 'PAYOUT' });
    if (!alreadyRecorded) {
      await LedgerEntry.insertMany([
        {
          account: 'VENDOR_PAYABLE',
          type: 'PAYOUT',
          debitPaise: settlement.netPayablePaise,
          creditPaise: 0,
          vendorId: settlement.vendorId,
          settlementId: settlement._id,
          description: `Payout settled (${settlement.payoutTransactionId})`,
        },
        {
          account: 'PLATFORM_CASH',
          type: 'PAYOUT',
          debitPaise: settlement.netPayablePaise,
          creditPaise: 0,
          vendorId: settlement.vendorId,
          settlementId: settlement._id,
          description: `Bank payout to vendor (${settlement.payoutTransactionId})`,
        },
      ]);
    }

    try {
      const Notification = require('../notifications/notification.model');
      const vendor = await Vendor.findById(settlement.vendorId).select('ownerId name').lean();
      if (vendor?.ownerId) {
        await Notification.create({
          user: vendor.ownerId,
          title: 'Payout Transferred',
          body: `₹${(settlement.netPayablePaise / 100).toFixed(2)} has been settled (Ref: ${settlement.payoutTransactionId}).`,
          type: 'payment',
          data: { settlementId: String(settlement._id), vendorId: String(settlement.vendorId) },
        });
      }
    } catch {
      // non-blocking
    }

    return settlement;
  }
}

module.exports = new LedgerService();
