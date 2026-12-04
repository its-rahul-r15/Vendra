'use strict';

jest.mock('../../src/modules/vendors/vendor.model', () => ({
  find: jest.fn(),
  findById: jest.fn(),
  findOne: jest.fn(),
}));

jest.mock('../../src/modules/restaurants/restaurant.model', () => ({
  find: jest.fn().mockReturnValue({ sort: jest.fn().mockResolvedValue([]) }),
  findOne: jest.fn(),
}));

const Vendor = require('../../src/modules/vendors/vendor.model');
const { requireApprovedSeller } = require('../../src/middlewares/seller.middleware');
const { ForbiddenError } = require('../../src/common/errors');

describe('Seller Authorization Middleware', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('rejects customer role with ForbiddenError', async () => {
    const req = { user: { id: 'u1', role: 'customer' }, headers: {}, query: {} };
    await expect(requireApprovedSeller(req, {}, jest.fn())).rejects.toThrow(ForbiddenError);
  });

  test('rejects seller with pending application', async () => {
    Vendor.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([
        { _id: 'v1', ownerId: 'u2', isActive: false, approval: { status: 'pending' } },
      ]),
    });

    const req = { user: { id: 'u2', role: 'merchant_owner' }, headers: {}, query: {} };
    await expect(requireApprovedSeller(req, {}, jest.fn())).rejects.toThrow(ForbiddenError);
  });

  test('rejects suspended vendor even if role is merchant_owner', async () => {
    Vendor.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([
        { _id: 'v1', ownerId: 'u2', isActive: false, approval: { status: 'suspended' } },
      ]),
    });

    const req = { user: { id: 'u2', role: 'merchant_owner' }, headers: {}, query: {} };
    await expect(requireApprovedSeller(req, {}, jest.fn())).rejects.toThrow(ForbiddenError);
  });

  test('prevents cross-seller IDOR via x-vendor-id header', async () => {
    Vendor.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([
        { _id: 'v_seller_a', ownerId: 'u_a', isActive: true, approval: { status: 'approved' } },
      ]),
    });

    const req = {
      user: { id: 'u_a', role: 'merchant_owner' },
      headers: { 'x-vendor-id': 'v_seller_b' },
      query: {},
    };
    await expect(requireApprovedSeller(req, {}, jest.fn())).rejects.toThrow(ForbiddenError);
  });

  test('attaches req.vendor for approved active seller', async () => {
    const approvedVendor = {
      _id: 'v_seller_a',
      name: 'Aura Studio',
      ownerId: 'u_a',
      isActive: true,
      approval: { status: 'approved' },
    };
    Vendor.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([approvedVendor]),
    });

    const req = { user: { id: 'u_a', role: 'merchant_owner' }, headers: {}, query: {} };
    const next = jest.fn();

    await requireApprovedSeller(req, {}, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.vendor).toEqual(approvedVendor);
  });
});
