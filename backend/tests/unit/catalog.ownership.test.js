'use strict';

jest.mock('../../src/modules/catalog/catalogItem.model', () => ({}));
jest.mock('../../src/modules/catalog/vendorListing.model', () => ({
  findById: jest.fn(),
  findOneAndUpdate: jest.fn(),
}));
jest.mock('../../src/modules/catalog/category.model', () => ({}));
jest.mock('../../src/modules/vendors/vendor.model', () => ({
  exists: jest.fn(),
}));
jest.mock('../../src/modules/audit', () => ({
  log: jest.fn(),
}));
jest.mock('../../src/modules/outbox', () => ({
  record: jest.fn(),
}));

const Vendor = require('../../src/modules/vendors/vendor.model');
const VendorListing = require('../../src/modules/catalog/vendorListing.model');
const catalogService = require('../../src/modules/catalog/catalog.service');
const { ForbiddenError, ValidationError } = require('../../src/common/errors');

describe('Seller catalog ownership', () => {
  const existing = {
    _id: 'listing-1',
    vendorId: 'vendor-1',
    lockedFields: [],
    toObject: () => ({ _id: 'listing-1', vendorId: 'vendor-1' }),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    VendorListing.findById.mockResolvedValue(existing);
    Vendor.exists.mockResolvedValue(true);
    VendorListing.findOneAndUpdate.mockResolvedValue({
      ...existing,
      toObject: () => ({ _id: 'listing-1', vendorId: 'vendor-1' }),
    });
  });

  test('seller edits are constrained to their active approved store', async () => {
    await catalogService.updateListing(
      'listing-1',
      { pricePaise: 1200 },
      { id: 'seller-1', role: 'merchant_owner' },
    );

    expect(Vendor.exists).toHaveBeenCalledWith({
      _id: 'vendor-1',
      ownerId: 'seller-1',
      'approval.status': 'approved',
      isActive: true,
    });
    expect(VendorListing.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'listing-1', vendorId: 'vendor-1' },
      { $set: { pricePaise: 1200 }, $inc: { version: 1 } },
      { new: true },
    );
  });

  test('seller cannot change listing ownership or its catalog item', async () => {
    await expect(
      catalogService.updateListing(
        'listing-1',
        { vendorId: 'vendor-2' },
        { id: 'seller-1', role: 'merchant_owner' },
      ),
    ).rejects.toThrow(ValidationError);

    expect(VendorListing.findOneAndUpdate).not.toHaveBeenCalled();
  });

  test('seller cannot edit listings when their store is inactive or unapproved', async () => {
    Vendor.exists.mockResolvedValue(false);

    await expect(
      catalogService.updateListing(
        'listing-1',
        { pricePaise: 1200 },
        { id: 'seller-1', role: 'merchant_owner' },
      ),
    ).rejects.toThrow(ForbiddenError);

    expect(VendorListing.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
