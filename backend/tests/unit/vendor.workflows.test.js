'use strict';

jest.mock('../../src/modules/orders/order.model', () => ({
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
}));
jest.mock('../../src/modules/payments/refund.model', () => ({
  create: jest.fn(),
}));
jest.mock('../../src/modules/orders/order.stateMachine', () => ({
  transition: jest.fn((order, status) => {
    order.orderStatus = status;
    order.status = status;
    return order;
  }),
}));
jest.mock('../../src/modules/notifications/notification.model', () => ({
  create: jest.fn().mockResolvedValue({}),
}));
jest.mock('../../src/modules/audit', () => ({
  log: jest.fn().mockResolvedValue({}),
}));
jest.mock('../../src/modules/inventory', () => ({
  inventoryService: { releaseReservation: jest.fn() },
}));
jest.mock('../../src/modules/ledger/ledger.service', () => ({
  recordOrderDelivered: jest.fn(),
}));
jest.mock('../../src/modules/ledger/ledgerEntry.model', () => ({}));
jest.mock('../../src/modules/ledger/settlement.model', () => ({}));

const Order = require('../../src/modules/orders/order.model');
const Refund = require('../../src/modules/payments/refund.model');
const auditService = require('../../src/modules/audit');
const vendorService = require('../../src/modules/vendors/vendor.service');

describe('Seller fulfillment and return workflows', () => {
  const vendor = { _id: 'vendor-1', name: 'Example Store' };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('seller shipment saves carrier, tracking, notes, and scoped order status', async () => {
    const order = {
      _id: 'order-1',
      orderNumber: 'ORD-1',
      vendorId: 'vendor-1',
      orderStatus: 'PACKED',
      status: 'PACKED',
      version: 1,
      timeline: [],
      shipping: {},
      payment: { method: 'ONLINE' },
      items: [],
      save: jest.fn().mockResolvedValue(undefined),
    };
    Order.findOne.mockResolvedValue(order);

    await vendorService.updateSellerOrderStatus(
      vendor,
      'order-1',
      {
        status: 'SHIPPED',
        sellerNotes: 'Packed carefully',
        shipping: {
          carrier: 'Example Courier',
          trackingNumber: 'TRACK-123',
          trackingUrl: 'https://carrier.example/track/TRACK-123',
        },
      },
      { id: 'seller-1', role: 'merchant_owner' },
    );

    expect(Order.findOne).toHaveBeenCalledWith({
      _id: 'order-1',
      $or: [{ vendorId: 'vendor-1' }, { restaurant: 'vendor-1' }],
    });
    expect(order.orderStatus).toBe('SHIPPED');
    expect(order.shipping).toEqual(
      expect.objectContaining({
        carrier: 'Example Courier',
        trackingNumber: 'TRACK-123',
        trackingUrl: 'https://carrier.example/track/TRACK-123',
      }),
    );
    expect(order.sellerNotes).toBe('Packed carefully');
    expect(order.save).toHaveBeenCalledTimes(1);
  });

  test('seller return approval creates a pending refund and audit entry', async () => {
    const order = {
      _id: 'order-2',
      orderNumber: 'ORD-2',
      vendorId: 'vendor-1',
      pricing: { totalPaise: 25000 },
      returnRequest: { status: 'REQUESTED', reason: 'Item damaged' },
      save: jest.fn().mockResolvedValue(undefined),
    };
    Order.findOne.mockResolvedValue(order);
    Refund.create.mockResolvedValue({});

    await vendorService.handleSellerReturnDecision(
      vendor,
      'order-2',
      { action: 'APPROVE', notes: 'Refund approved' },
      { id: 'seller-1', role: 'merchant_owner' },
    );

    expect(order.returnRequest.status).toBe('APPROVED');
    expect(order.refund).toEqual(
      expect.objectContaining({ status: 'PENDING', amountPaise: 25000 }),
    );
    expect(Refund.create).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order-2',
        amountPaise: 25000,
        status: 'PENDING',
      }),
    );
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SELLER_RETURN_APPROVE' }),
    );
  });

  test('seller return rejection records a reason without creating a refund', async () => {
    const order = {
      _id: 'order-3',
      orderNumber: 'ORD-3',
      vendorId: 'vendor-1',
      returnRequest: { status: 'REQUESTED', reason: 'Item damaged' },
      save: jest.fn().mockResolvedValue(undefined),
    };
    Order.findOne.mockResolvedValue(order);

    await vendorService.handleSellerReturnDecision(
      vendor,
      'order-3',
      { action: 'REJECT', reason: 'Return window exceeded' },
      { id: 'seller-1', role: 'merchant_owner' },
    );

    expect(order.returnRequest.status).toBe('REJECTED');
    expect(order.returnRequest.rejectionReason).toBe('Return window exceeded');
    expect(Refund.create).not.toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SELLER_RETURN_REJECT',
        reason: 'Return window exceeded',
      }),
    );
  });
});
