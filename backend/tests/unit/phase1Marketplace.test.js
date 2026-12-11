'use strict';

jest.mock('../../src/modules/ledger/ledgerEntry.model', () => ({
  exists: jest.fn(),
  find: jest.fn(),
  insertMany: jest.fn().mockResolvedValue([]),
  create: jest.fn().mockResolvedValue({}),
}));

jest.mock('../../src/modules/ledger/settlement.model', () => ({
  aggregate: jest.fn(),
  create: jest.fn(),
  findById: jest.fn(),
  find: jest.fn(),
  countDocuments: jest.fn(),
}));

jest.mock('../../src/modules/vendors/vendor.model', () => ({
  findById: jest.fn(),
}));

jest.mock('../../src/modules/admin/feeConfig.model', () => ({
  findOne: jest.fn(),
}));

jest.mock('../../src/modules/cart/cart.model', () => ({
  findOne: jest.fn(),
  create: jest.fn(),
}));

jest.mock('../../src/modules/menu/menu.service', () => ({
  getMenuItem: jest.fn(),
}));

jest.mock('../../src/modules/catalog/vendorListing.model', () => ({
  findById: jest.fn(),
  findOneAndUpdate: jest.fn(),
}));

jest.mock('../../src/modules/inventory/inventoryMovement.model', () => ({
  create: jest.fn().mockResolvedValue({}),
}));

const LedgerEntry = require('../../src/modules/ledger/ledgerEntry.model');
const Settlement = require('../../src/modules/ledger/settlement.model');
const FeeConfig = require('../../src/modules/admin/feeConfig.model');
const Cart = require('../../src/modules/cart/cart.model');
const VendorListing = require('../../src/modules/catalog/vendorListing.model');
const InventoryMovement = require('../../src/modules/inventory/inventoryMovement.model');

const ledgerService = require('../../src/modules/ledger/ledger.service');
const cartService = require('../../src/modules/cart/cart.service');
const inventoryService = require('../../src/modules/inventory/inventory.service');

describe('Phase 1 Marketplace Service Verification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('cartService.getCart groups items by seller and sums subtotals in paise', async () => {
    const cartDoc = {
      items: [
        { vendorId: 'v1', vendorName: 'Alpha Store', pricePaise: 50000, quantity: 2 },
        { vendorId: 'v2', vendorName: 'Beta Crafts', pricePaise: 25000, quantity: 1 },
        { vendorId: 'v1', vendorName: 'Alpha Store', pricePaise: 15000, quantity: 1 },
      ],
    };
    Cart.findOne.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue(cartDoc),
      }),
    });

    const formatted = await cartService.getCart('user-1');

    expect(formatted.subtotalPaise).toBe(140000);
    expect(formatted.sellerGroups).toHaveLength(2);
    expect(formatted.sellerGroups[0]).toMatchObject({
      vendorId: 'v1',
      vendorName: 'Alpha Store',
      subtotalPaise: 115000,
    });
    expect(formatted.sellerGroups[1]).toMatchObject({
      vendorId: 'v2',
      vendorName: 'Beta Crafts',
      subtotalPaise: 25000,
    });
  });

  test('cartService.addItem stores V2 variant/color with deterministic cartKey and clears legacy food cart', async () => {
    const mockListing = {
      _id: 'list-1',
      isAvailable: true,
      pricePaise: 40000,
      mrpPaise: 50000,
      variants: [{ name: 'Large', pricePaise: 55000, mrpPaise: 65000, stock: 10 }],
      itemId: {
        name: 'Ceramic Vase',
        media: [{ url: 'https://img/vase.jpg', isPrimary: true }],
        attributes: { unit: 'piece' },
      },
      vendorId: { _id: 'vendor-99', name: 'Jaipur Pottery', isOpen: true, isActive: true },
    };

    VendorListing.findById.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue(mockListing),
      }),
    });

    const mockCart = {
      user: 'user-1',
      restaurant: 'old-rest-1',
      appliedCoupon: { code: 'OLD50' },
      items: [{ type: 'menu_item', menuItem: 'm1', name: 'Dosa', price: 100, quantity: 1 }],
      save: jest.fn().mockResolvedValue(true),
    };

    Cart.findOne.mockReturnValue({
      populate: jest.fn().mockResolvedValue(mockCart),
    });

    const res = await cartService.addItem('user-1', {
      listingId: 'list-1',
      quantity: 2,
      variantName: 'Large',
      color: 'Teal',
    });

    expect(mockCart.restaurant).toBeUndefined();
    expect(mockCart.appliedCoupon).toBeUndefined();
    expect(mockCart.items).toHaveLength(1);
    expect(mockCart.items[0]).toMatchObject({
      type: 'listing',
      cartKey: 'list-1::Large::Teal',
      pricePaise: 55000,
      mrpPaise: 65000,
      quantity: 2,
      variantName: 'Large',
      color: 'Teal',
    });
    expect(res.subtotalPaise).toBe(110000);
    expect(res.sellerGroups).toHaveLength(1);
  });

  test('ledgerService.getVendorBalance subtracts pending/requested payouts from ledger balance', async () => {
    LedgerEntry.find.mockReturnValue({
      lean: jest.fn().mockResolvedValue([
        { creditPaise: 100000, debitPaise: 0 },
        { creditPaise: 0, debitPaise: 20000 },
      ]),
    });
    Settlement.aggregate.mockResolvedValue([{ total: 30000 }]);

    const bal = await ledgerService.getVendorBalance('vendor-1');

    expect(bal.balancePaise).toBe(80000);
    expect(bal.reservedForPendingPayoutsPaise).toBe(30000);
    expect(bal.availableForPayoutPaise).toBe(50000);
  });

  test('ledgerService.requestSellerPayout enforces bank details, min payout, and creates REQUESTED settlement', async () => {
    FeeConfig.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue({ minPayoutPaise: 10000 }),
    });
    LedgerEntry.find.mockReturnValue({
      lean: jest.fn().mockResolvedValue([{ creditPaise: 60000, debitPaise: 0 }]),
    });
    Settlement.aggregate.mockResolvedValue([]);

    await expect(
      ledgerService.requestSellerPayout(
        { _id: 'vendor-1', name: 'Craft Studio', kyc: {} },
        { amountPaise: 20000, payoutMethod: 'BANK_TRANSFER' },
        { id: 'seller-1' }
      )
    ).rejects.toThrow(/configure your bank account/i);

    Settlement.create.mockResolvedValue({
      _id: 'set-1',
      status: 'REQUESTED',
      netPayablePaise: 25000,
    });

    const created = await ledgerService.requestSellerPayout(
      {
        _id: 'vendor-1',
        name: 'Craft Studio',
        kyc: { bankAccountLast4: '4321', bankIfsc: 'HDFC0001234', bankAccountName: 'Craft Studio' },
      },
      { amountPaise: 25000, payoutMethod: 'BANK_TRANSFER' },
      { id: 'seller-1' }
    );

    expect(Settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        vendorId: 'vendor-1',
        netPayablePaise: 25000,
        status: 'REQUESTED',
        payoutMethod: 'BANK_TRANSFER',
      })
    );
    expect(created.status).toBe('REQUESTED');
  });

  test('ledgerService.markPayoutPaidAdmin records PAYOUT debit once and stays idempotent on repeat calls', async () => {
    const settlement = {
      _id: 'set-10',
      vendorId: 'vendor-1',
      netPayablePaise: 25000,
      status: 'APPROVED',
      save: jest.fn().mockResolvedValue(true),
    };
    Settlement.findById.mockResolvedValue(settlement);
    LedgerEntry.exists.mockResolvedValue(null);

    await ledgerService.markPayoutPaidAdmin('admin-1', 'set-10', { payoutTransactionId: 'UTR123' });

    expect(settlement.status).toBe('PAID');
    expect(settlement.payoutTransactionId).toBe('UTR123');
    expect(LedgerEntry.insertMany).toHaveBeenCalledTimes(1);

    // Repeating call when already PAID is a safe no-op
    await ledgerService.markPayoutPaidAdmin('admin-1', 'set-10', { payoutTransactionId: 'UTR999' });
    expect(LedgerEntry.insertMany).toHaveBeenCalledTimes(1);
  });

  test('inventoryService.reserveStock decrements matched variant stock atomically and logs movement', async () => {
    VendorListing.findById.mockResolvedValue({
      _id: 'list-1',
      vendorId: 'v1',
      isAvailable: true,
      stock: { track: true, available: 10, reserved: 0 },
      variants: [{ _id: 'var-1', name: 'Red / M', stock: 4 }],
    });
    VendorListing.findOneAndUpdate.mockResolvedValue({
      _id: 'list-1',
      vendorId: 'v1',
      stock: { track: true, available: 8, reserved: 2 },
    });

    const res = await inventoryService.reserveStock(
      [{ listingId: 'list-1', quantity: 2, variantName: 'Red / M' }],
      'ord-1',
      { id: 'user-1', role: 'customer' }
    );

    expect(res.success).toBe(true);
    expect(VendorListing.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: 'list-1',
        variants: { $elemMatch: { _id: 'var-1', stock: { $gte: 2 } } },
      }),
      expect.objectContaining({
        $inc: {
          'stock.available': -2,
          'stock.reserved': 2,
          'variants.$.stock': -2,
        },
      }),
      { new: true }
    );
    expect(InventoryMovement.create).toHaveBeenCalled();
  });
});
