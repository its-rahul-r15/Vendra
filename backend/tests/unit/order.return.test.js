'use strict';

jest.mock('../../src/modules/orders/order.model', () => ({
  findById: jest.fn(),
}));
jest.mock('../../src/modules/payments/payment.model', () => ({}));
jest.mock('../../src/modules/cart/cart.service', () => ({}));
jest.mock('../../src/modules/restaurants/restaurant.service', () => ({}));
jest.mock('../../src/modules/orders/order.stateMachine', () => ({}));
jest.mock('../../src/config/queue', () => ({
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  analyticsQueue: {},
}));
jest.mock('../../src/integrations/razorpay.client', () => ({}));
jest.mock('../../src/config/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));
jest.mock('../../src/modules/vendors/vendor.model', () => ({
  findById: jest.fn(),
}));
jest.mock('../../src/modules/notifications/notification.model', () => ({
  create: jest.fn().mockResolvedValue({}),
}));

const Order = require('../../src/modules/orders/order.model');
const Vendor = require('../../src/modules/vendors/vendor.model');
const orderService = require('../../src/modules/orders/order.service');
const { BusinessError } = require('../../src/common/errors');

describe('Customer return eligibility', () => {
  function makeOrder(deliveredAt) {
    return {
      _id: 'order-1',
      orderNumber: 'ORD-1',
      user: 'customer-1',
      vendorId: 'vendor-1',
      orderStatus: 'DELIVERED',
      createdAt: deliveredAt,
      shipping: { deliveredAt },
      returnRequest: { status: 'NONE' },
      save: jest.fn().mockResolvedValue(undefined),
    };
  }

  function mockVendor(policies) {
    const query = {
      select: jest.fn(),
      lean: jest.fn().mockResolvedValue({ _id: 'vendor-1', ownerId: 'seller-1', policies }),
    };
    query.select.mockReturnValue(query);
    Vendor.findById.mockReturnValue(query);
  }

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('accepts a return request within the store return window', async () => {
    const deliveredAt = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const order = makeOrder(deliveredAt);
    Order.findById.mockResolvedValue(order);
    mockVendor({ acceptsReturns: true, returnWindowDays: 7 });

    await orderService.requestReturn(
      'order-1',
      { reason: 'Item arrived damaged' },
      { id: 'customer-1' },
    );

    expect(order.returnRequest.status).toBe('REQUESTED');
    expect(order.save).toHaveBeenCalledTimes(1);
  });

  test('rejects returns when the store disables them', async () => {
    const order = makeOrder(new Date());
    Order.findById.mockResolvedValue(order);
    mockVendor({ acceptsReturns: false, returnWindowDays: 7 });

    await expect(
      orderService.requestReturn('order-1', { reason: 'Changed my mind' }, { id: 'customer-1' }),
    ).rejects.toThrow(BusinessError);
    expect(order.save).not.toHaveBeenCalled();
  });

  test('rejects returns after the configured return window', async () => {
    const deliveredAt = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    const order = makeOrder(deliveredAt);
    Order.findById.mockResolvedValue(order);
    mockVendor({ acceptsReturns: true, returnWindowDays: 7 });

    await expect(
      orderService.requestReturn('order-1', { reason: 'Changed my mind' }, { id: 'customer-1' }),
    ).rejects.toThrow(BusinessError);
    expect(order.save).not.toHaveBeenCalled();
  });
});
