'use strict';

jest.mock('../../src/modules/vendors/vendor.model', () => {
  const Vendor = jest.fn(function VendorModel(data) {
    Object.assign(this, data);
    this.save = jest.fn().mockResolvedValue(this);
  });
  Vendor.find = jest.fn();
  Vendor.findById = jest.fn();
  Vendor.findOne = jest.fn();
  return Vendor;
});

jest.mock('../../src/modules/users/user.model', () => ({
  findById: jest.fn(),
}));

jest.mock('../../src/modules/notifications/notification.model', () => ({
  create: jest.fn(),
}));

jest.mock('../../src/modules/audit', () => ({
  log: jest.fn(),
}));

jest.mock('uuid', () => ({ v4: jest.fn(() => 'test-uuid') }));

const Vendor = require('../../src/modules/vendors/vendor.model');
const User = require('../../src/modules/users/user.model');
const Notification = require('../../src/modules/notifications/notification.model');
const auditService = require('../../src/modules/audit');
const vendorService = require('../../src/modules/vendors/vendor.service');
const { ROLES } = require('../../src/common/constants/roles');

describe('Vendor onboarding and store resolution', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Vendor.findOne.mockResolvedValue(null);
    Notification.create.mockResolvedValue({});
    auditService.log.mockResolvedValue({});
  });

  test('seller application remains pending and does not assign a role from request data', async () => {
    const user = { _id: 'user-1', name: 'Owner', role: ROLES.CUSTOMER };
    User.findById.mockResolvedValue(user);

    const application = await vendorService.applyAsSeller('user-1', {
      businessName: 'Example Store',
      businessType: 'commerce',
      ownerName: 'Owner',
      phone: '+911234567890',
      email: 'owner@example.com',
      address: {
        line1: '12 Market Road',
        city: 'Delhi',
        state: 'Delhi',
        pincode: '110001',
      },
      role: ROLES.MERCHANT_OWNER,
    });

    expect(application.ownerId).toBe('user-1');
    expect(application.approval.status).toBe('pending');
    expect(application.isActive).toBe(false);
    expect(application).not.toHaveProperty('role');
    expect(user.role).toBe(ROLES.CUSTOMER);
  });

  test('approval promotes a customer to seller', async () => {
    const vendor = {
      _id: 'vendor-1',
      ownerId: 'owner-1',
      approval: { status: 'pending' },
      kyc: { kycStatus: 'unverified' },
      save: jest.fn().mockResolvedValue(undefined),
    };
    const owner = {
      role: ROLES.CUSTOMER,
      save: jest.fn().mockResolvedValue(undefined),
    };
    Vendor.findById.mockResolvedValue(vendor);
    User.findById.mockResolvedValue(owner);

    await vendorService.approveVendor('vendor-1', { id: 'admin-1' });

    expect(owner.role).toBe(ROLES.MERCHANT_OWNER);
    expect(owner.restaurantId).toBe('vendor-1');
    expect(owner.save).toHaveBeenCalledTimes(1);
  });

  test('approval preserves an existing administrator role', async () => {
    const vendor = {
      _id: 'vendor-1',
      ownerId: 'owner-1',
      approval: { status: 'pending' },
      kyc: { kycStatus: 'unverified' },
      save: jest.fn().mockResolvedValue(undefined),
    };
    const owner = {
      role: ROLES.SUPER_ADMIN,
      save: jest.fn().mockResolvedValue(undefined),
    };
    Vendor.findById.mockResolvedValue(vendor);
    User.findById.mockResolvedValue(owner);

    await vendorService.approveVendor('vendor-1', { id: 'admin-1' });

    expect(owner.role).toBe(ROLES.SUPER_ADMIN);
    expect(owner.restaurantId).toBe('vendor-1');
    expect(owner.save).toHaveBeenCalledTimes(1);
    expect(vendor.approval.status).toBe('approved');
  });

  test('resolves only approved active stores owned or staffed by the user', async () => {
    const stores = [{ _id: 'vendor-1' }];
    const lean = jest.fn().mockResolvedValue(stores);
    const sort = jest.fn().mockReturnValue({ lean });
    Vendor.find.mockReturnValue({ sort });

    await expect(vendorService.getMyStores('user-1')).resolves.toBe(stores);

    expect(Vendor.find).toHaveBeenCalledWith({
      $or: [{ ownerId: 'user-1' }, { 'staff.userId': 'user-1' }],
      'approval.status': 'approved',
      isActive: true,
    });
    expect(sort).toHaveBeenCalledWith({ createdAt: -1 });
  });
});
