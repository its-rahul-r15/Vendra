'use strict';

process.env.NODE_ENV = 'test';
process.env.PORT = process.env.PORT || '3000';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/ftafat_test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-key-at-least-32-chars';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-key-at-least-32-chars';
process.env.JWT_ACCESS_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '30d';
process.env.ALLOWED_ORIGINS = 'http://localhost:5173';
process.env.RAZORPAY_KEY_ID = 'rzp_test_123';
process.env.RAZORPAY_KEY_SECRET = 'secret_123';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_123';
process.env.FIREBASE_PROJECT_ID = 'ftafat-test';
process.env.FIREBASE_SERVICE_ACCOUNT_PATH = 'tests/fixtures/firebase-service-account.json';
process.env.FIREBASE_PRIVATE_KEY = 'test-key';
process.env.FIREBASE_CLIENT_EMAIL = 'test@ftafat-test.iam.gserviceaccount.com';

const { transition, canTransition, getNextStatuses } = require('../../src/modules/orders/order.stateMachine');
const { ORDER_STATUS } = require('../../src/common/constants/orderStatuses');
const { BusinessError } = require('../../src/common/errors');

describe('Order State Machine', () => {
  let mockOrder;

  beforeEach(() => {
    mockOrder = {
      orderStatus: ORDER_STATUS.PENDING,
      timeline: [],
    };
  });

  test('allows transition from PENDING to CONFIRMED and updates timeline', () => {
    const updated = transition(mockOrder, ORDER_STATUS.CONFIRMED);
    expect(updated.orderStatus).toBe(ORDER_STATUS.CONFIRMED);
    expect(updated.timeline.length).toBe(1);
    expect(updated.timeline[0].status).toBe(ORDER_STATUS.CONFIRMED);
  });

  test('allows e-commerce seller flow PLACED -> CONFIRMED -> PACKED -> SHIPPED -> DELIVERED', () => {
    const ecomOrder = { orderStatus: ORDER_STATUS.PLACED, timeline: [] };
    const sellerActor = { id: 'seller_1', role: 'merchant_owner' };

    transition(ecomOrder, ORDER_STATUS.CONFIRMED, { actor: sellerActor });
    transition(ecomOrder, ORDER_STATUS.PACKED, { actor: sellerActor });
    transition(ecomOrder, ORDER_STATUS.SHIPPED, { actor: sellerActor });
    transition(ecomOrder, ORDER_STATUS.DELIVERED, { actor: sellerActor });

    expect(ecomOrder.orderStatus).toBe(ORDER_STATUS.DELIVERED);
    expect(ecomOrder.timeline.length).toBe(4);
  });

  test('disallows invalid transition from PENDING to DELIVERED', () => {
    expect(() => {
      transition(mockOrder, ORDER_STATUS.DELIVERED);
    }).toThrow(BusinessError);
  });

  test('canTransition correctly checks feasibility without mutation', () => {
    expect(canTransition(ORDER_STATUS.PREPARING, ORDER_STATUS.READY_FOR_PICKUP)).toBe(true);
    expect(canTransition(ORDER_STATUS.PREPARING, ORDER_STATUS.DELIVERED)).toBe(false);
  });

  test('getNextStatuses includes CONFIRMED and CANCELLED for PENDING', () => {
    const next = getNextStatuses(ORDER_STATUS.PENDING);
    expect(next).toContain(ORDER_STATUS.CONFIRMED);
    expect(next).toContain(ORDER_STATUS.CANCELLED);
  });
});
