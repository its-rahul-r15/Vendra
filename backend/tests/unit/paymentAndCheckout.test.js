'use strict';

jest.mock('../../src/modules/payments/payment.model', () => {
  const PaymentMock = jest.fn(function (data) {
    Object.assign(this, data);
    this.save = jest.fn().mockResolvedValue(this);
  });
  PaymentMock.findOne = jest.fn();
  PaymentMock.updateMany = jest.fn().mockResolvedValue({});
  return PaymentMock;
});

jest.mock('../../src/modules/payments/webhookEvent.model', () => {
  const WebhookMock = jest.fn(function (data) {
    Object.assign(this, data);
    this.save = jest.fn().mockResolvedValue(this);
  });
  WebhookMock.findOne = jest.fn();
  return WebhookMock;
});

jest.mock('../../src/modules/payments/refund.model', () => ({}));

jest.mock('../../src/modules/checkout/checkoutSession.model', () => {
  const SessionMock = jest.fn(function (data) {
    Object.assign(this, data);
    this._id = 'sess-1';
    this.save = jest.fn().mockResolvedValue(this);
  });
  SessionMock.findById = jest.fn();
  SessionMock.findOne = jest.fn();
  SessionMock.findByIdAndUpdate = jest.fn().mockResolvedValue({});
  return SessionMock;
});

jest.mock('../../src/modules/orders/order.model', () => {
  let counter = 0;
  const OrderMock = jest.fn(function (data) {
    counter += 1;
    Object.assign(this, data);
    this._id = `ord-${counter}`;
    this.save = jest.fn().mockResolvedValue(this);
  });
  OrderMock.findById = jest.fn();
  OrderMock.findOne = jest.fn();
  OrderMock.updateMany = jest.fn().mockResolvedValue({});
  OrderMock.deleteMany = jest.fn().mockResolvedValue({});
  return OrderMock;
});

jest.mock('../../src/modules/catalog/vendorListing.model', () => ({
  find: jest.fn(),
}));

jest.mock('../../src/modules/admin/feeConfig.model', () => ({
  findOne: jest.fn(),
}));

jest.mock('../../src/modules/settings', () => ({
  settingsService: {
    isVerticalAvailable: jest.fn().mockResolvedValue({ available: true }),
  },
}));

jest.mock('../../src/modules/inventory', () => ({
  inventoryService: {
    reserveStock: jest.fn().mockResolvedValue({ success: true }),
    commitReservation: jest.fn().mockResolvedValue(undefined),
    releaseReservation: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../src/modules/coupons/coupon.service', () => ({
  validateCoupon: jest.fn(),
  redeemCoupon: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/integrations/razorpay.client', () => ({
  createOrder: jest.fn(),
  verifyPaymentSignature: jest.fn(),
  verifyWebhookSignature: jest.fn(),
}));

jest.mock('../../src/modules/orders/order.stateMachine', () => ({
  transition: jest.fn((order, status) => {
    order.orderStatus = status;
    order.status = status;
    return order;
  }),
}));

jest.mock('../../src/modules/vendors/vendor.model', () => ({
  findById: jest.fn(() => ({ select: jest.fn(() => ({ lean: jest.fn().mockResolvedValue(null) })) })),
}));

jest.mock('../../src/modules/notifications/notification.model', () => ({
  create: jest.fn().mockResolvedValue({}),
}));

const paymentService = require('../../src/modules/payments/payment.service');
const checkoutService = require('../../src/modules/checkout/checkout.service');
const Payment = require('../../src/modules/payments/payment.model');
const WebhookEvent = require('../../src/modules/payments/webhookEvent.model');
const CheckoutSession = require('../../src/modules/checkout/checkoutSession.model');
const VendorListing = require('../../src/modules/catalog/vendorListing.model');
const FeeConfig = require('../../src/modules/admin/feeConfig.model');
const couponService = require('../../src/modules/coupons/coupon.service');
const razorpayClient = require('../../src/integrations/razorpay.client');
const { inventoryService } = require('../../src/modules/inventory');

describe('Phase 0 Payment & Multi-Seller Checkout Fixes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('confirmPayment rejects requests missing razorpay_signature', async () => {
    await expect(
      paymentService.confirmPayment(
        { razorpay_order_id: 'order_rzp_1', razorpay_payment_id: 'pay_1' },
        'user-1'
      )
    ).rejects.toThrow('razorpay_order_id, razorpay_payment_id, and razorpay_signature are required');
  });

  test('confirmPayment blocks cross-user checkout session confirmation', async () => {
    razorpayClient.verifyPaymentSignature.mockReturnValue(true);
    CheckoutSession.findById.mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: 'sess-1',
        userId: 'owner-user',
        orders: [],
      }),
    });

    await expect(
      paymentService.confirmPayment(
        {
          razorpay_order_id: 'order_rzp_1',
          razorpay_payment_id: 'pay_1',
          razorpay_signature: 'sig_1',
          sessionId: 'sess-1',
        },
        'attacker-user'
      )
    ).rejects.toThrow('belongs to another user');
  });

  test('processWebhookEvent commits stock once and ignores duplicate eventIds', async () => {
    razorpayClient.verifyWebhookSignature.mockReturnValue(true);
    WebhookEvent.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ eventId: 'evt-1', status: 'PROCESSED' });

    const order = {
      _id: 'ord-1',
      orderNumber: 'FTF-1',
      vendorId: 'v1',
      customerId: 'u1',
      orderStatus: 'PAYMENT_PENDING',
      status: 'PAYMENT_PENDING',
      payment: { method: 'ONLINE', status: 'pending' },
      pricing: { totalPaise: 50000 },
      items: [{ listingId: 'l1', quantity: 2 }],
      save: jest.fn().mockResolvedValue(undefined),
    };
    const session = {
      _id: 'sess-1',
      userId: 'u1',
      status: 'PAYMENT_PENDING',
      orders: [order],
      save: jest.fn().mockResolvedValue(undefined),
    };
    CheckoutSession.findOne.mockReturnValue({
      populate: jest.fn().mockResolvedValue(session),
    });
    Payment.findOne.mockResolvedValue(null);

    const res1 = await paymentService.processWebhookEvent({
      eventId: 'evt-1',
      eventType: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_1', order_id: 'order_rzp_1' } } },
      signatureHeader: 'valid_sig',
      rawBody: '{}',
    });
    expect(res1.status).toBe('PROCESSED');
    expect(order.orderStatus).toBe('PLACED');
    expect(order.save).toHaveBeenCalledTimes(1);
    expect(inventoryService.commitReservation).toHaveBeenCalledTimes(1);

    const res2 = await paymentService.processWebhookEvent({
      eventId: 'evt-1',
      eventType: 'payment.captured',
      payload: {},
      signatureHeader: 'valid_sig',
      rawBody: '{}',
    });
    expect(res2.status).toBe('DUPLICATE_IGNORED');
    expect(inventoryService.commitReservation).toHaveBeenCalledTimes(1);
  });

  test('createSession splits multi-seller sub-order totals accurately and passes amount to Razorpay', async () => {
    FeeConfig.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        deliveryFeeEnabled: true,
        baseDeliveryFee: 3000,
        packagingFeeEnabled: true,
        packagingFee: 1000,
        taxEnabled: true,
        taxPercent: 10,
      }),
    });

    VendorListing.find.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue([
          {
            _id: 'l1',
            vertical: 'commerce',
            isAvailable: true,
            pricePaise: 10000,
            variants: [],
            vendorId: { _id: 'v1', ownerId: 'o1', commission: { percent: 10, flatPaise: 0 } },
            itemId: { _id: 'i1', name: 'Item A', tax: { gstPercent: 10 }, attributes: { unit: 'pc' } },
          },
          {
            _id: 'l2',
            vertical: 'commerce',
            isAvailable: true,
            pricePaise: 20000,
            variants: [],
            vendorId: { _id: 'v2', ownerId: 'o2', commission: { percent: 15, flatPaise: 0 } },
            itemId: { _id: 'i2', name: 'Item B', tax: { gstPercent: 10 }, attributes: { unit: 'pc' } },
          },
        ]),
      }),
    });

    couponService.validateCoupon.mockResolvedValue({
      coupon: { _id: 'c1', code: 'SAVE30' },
      discountAmount: 3000,
    });
    razorpayClient.createOrder.mockResolvedValue({ id: 'order_rzp_multi' });

    const res = await checkoutService.createSession({
      userId: 'u1',
      items: [
        { listingId: 'l1', quantity: 1 },
        { listingId: 'l2', quantity: 1 },
      ],
      address: { line1: '123 St', city: 'Delhi', state: 'Delhi', pincode: '110001' },
      couponCode: 'SAVE30',
      paymentMethod: 'ONLINE',
    });

    // Session items: 10000 + 20000 = 30000; tax 10% = 3000; delivery = 3000; packaging = 1000; discount = 3000 => 34000
    expect(res.amountPaise).toBe(34000);
    expect(razorpayClient.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 34000 })
    );
    expect(res.orders).toHaveLength(2);

    const subOrdersTotal = res.orders.reduce((s, o) => s + o.pricing.totalPaise, 0);
    const subOrdersDelivery = res.orders.reduce((s, o) => s + o.pricing.deliveryPaise, 0);
    const subOrdersDiscount = res.orders.reduce((s, o) => s + o.pricing.discountPaise, 0);
    expect(subOrdersTotal).toBe(res.amountPaise);
    expect(subOrdersDelivery).toBe(3000);
    expect(subOrdersDiscount).toBe(3000);
  });

  test('createSession rolls back reserved stock if Razorpay order creation fails', async () => {
    FeeConfig.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });
    VendorListing.find.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue([
          {
            _id: 'l1',
            vertical: 'commerce',
            isAvailable: true,
            pricePaise: 10000,
            variants: [],
            vendorId: { _id: 'v1', ownerId: 'o1', commission: { percent: 10, flatPaise: 0 } },
            itemId: { _id: 'i1', name: 'Item A', attributes: { unit: 'pc' } },
          },
        ]),
      }),
    });
    razorpayClient.createOrder.mockRejectedValue(new Error('Razorpay down'));

    await expect(
      checkoutService.createSession({
        userId: 'u1',
        items: [{ listingId: 'l1', quantity: 2 }],
        address: { line1: '123 St', city: 'Delhi', state: 'Delhi', pincode: '110001' },
        paymentMethod: 'ONLINE',
      })
    ).rejects.toThrow('Razorpay down');

    expect(inventoryService.releaseReservation).toHaveBeenCalledWith(
      [{ listingId: 'l1', quantity: 2 }],
      null,
      null,
      'CHECKOUT_ROLLBACK'
    );
  });
});
