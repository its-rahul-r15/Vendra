'use strict';

const { Router } = require('express');
const controller = require('./admin.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const { requireRole } = require('../../middlewares/rbac.middleware');
const { ROLES } = require('../../common/constants/roles');

const router = Router();

router.use(authenticate);

const requireAnyAdmin = requireRole(
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
  ROLES.OPS_ADMIN,
  ROLES.CATALOG_ADMIN,
  ROLES.SUPPORT_ADMIN,
  ROLES.FINANCE_ADMIN
);
const requireCatalogAdmin = requireRole(ROLES.ADMIN, ROLES.OPS_ADMIN, ROLES.CATALOG_ADMIN);
const requireOpsOrSupport = requireRole(ROLES.ADMIN, ROLES.OPS_ADMIN, ROLES.SUPPORT_ADMIN);
const requireFinanceAdmin = requireRole(ROLES.ADMIN, ROLES.OPS_ADMIN, ROLES.FINANCE_ADMIN);
const requireSuperAdmin = requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN);

router.get('/dashboard', requireAnyAdmin, controller.getDashboard);
router.get('/users', requireOpsOrSupport, controller.listUsers);
router.get('/users/:userId/detail', requireOpsOrSupport, controller.getUserDetail);
router.patch('/users/:userId', requireSuperAdmin, controller.updateUser);
router.get('/reviews', requireOpsOrSupport, controller.listReviews);
router.patch('/reviews/:id/visibility', requireOpsOrSupport, controller.toggleReviewVisibility);
router.get('/restaurants', requireRole(ROLES.ADMIN, ROLES.OPS_ADMIN, ROLES.CATALOG_ADMIN, ROLES.FINANCE_ADMIN), controller.listRestaurants);
router.patch('/restaurants/:restaurantId', requireCatalogAdmin, controller.updateRestaurant);
router.patch('/restaurants/:restaurantId/status', requireCatalogAdmin, controller.updateRestaurant);
router.get('/sellers/:vendorId/products', requireCatalogAdmin, controller.getSellerProducts);
router.patch('/sellers/:vendorId/products/:listingId/toggle', requireCatalogAdmin, controller.toggleSellerProductAvailability);
router.delete('/sellers/:vendorId/products/:listingId', requireCatalogAdmin, controller.deleteSellerProduct);
router.patch('/sellers/:vendorId/commission', requireFinanceAdmin, controller.updateSellerCommission);
router.get('/sellers/:vendorId/earnings', requireFinanceAdmin, controller.getSellerEarnings);
router.get('/sellers/:vendorId/orders', requireAnyAdmin, controller.getSellerOrders);
router.post('/sellers/:vendorId/suspend', requireRole(ROLES.ADMIN, ROLES.OPS_ADMIN), controller.suspendSeller);
router.post('/sellers/:vendorId/reactivate', requireRole(ROLES.ADMIN, ROLES.OPS_ADMIN), controller.reactivateSeller);

router.get('/payouts', requireFinanceAdmin, controller.listPayouts);
router.post('/payouts', requireFinanceAdmin, controller.createPayout);
router.post('/payouts/:id/approve', requireFinanceAdmin, controller.approvePayout);
router.post('/payouts/:id/reject', requireFinanceAdmin, controller.rejectPayout);
router.post('/payouts/:id/mark-paid', requireFinanceAdmin, controller.markPayoutPaid);
router.get('/payments', requireFinanceAdmin, controller.listPayments);
router.get('/returns', requireOpsOrSupport, controller.listReturns);

router.get('/audit-logs', requireAnyAdmin, controller.getAuditLogs);
router.get('/fees', requireRole(ROLES.ADMIN, ROLES.OPS_ADMIN, ROLES.FINANCE_ADMIN), controller.getFees);
router.put('/fees', requireFinanceAdmin, controller.updateFees);
router.patch('/fees', requireFinanceAdmin, controller.updateFees);

router.get('/categories', requireCatalogAdmin, controller.listCategories);
router.post('/categories', requireCatalogAdmin, controller.createCategory);
router.put('/categories/reorder', requireCatalogAdmin, controller.reorderCategories);
router.put('/categories/:id', requireCatalogAdmin, controller.updateCategory);
router.delete('/categories/:id', requireCatalogAdmin, controller.deleteCategory);
router.post('/categories/purge-food', requireCatalogAdmin, controller.purgeFoodCategories);

router.get('/orders', requireAnyAdmin, controller.listOrders);
router.patch('/orders/bulk-status', requireOpsOrSupport, controller.bulkUpdateOrderStatus);
router.patch('/orders/:id/status', requireOpsOrSupport, controller.updateOrderStatus);
// NEW: Refund & Invoice routes
router.post('/orders/:id/refund', requireRole(ROLES.ADMIN, ROLES.FINANCE_ADMIN, ROLES.SUPPORT_ADMIN), controller.processRefund);
router.post('/orders/:id/invoice', requireFinanceAdmin, controller.generateInvoice);
router.post('/orders/:id/invoice/send', requireFinanceAdmin, controller.sendInvoice);
router.get('/orders/:id/detail', requireAnyAdmin, controller.getOrderDetail);
router.get('/orders/:id/invoice/download', requireAnyAdmin, controller.downloadInvoice);

router.post('/notifications', requireOpsOrSupport, controller.sendNotification);
router.get('/notifications', requireAnyAdmin, controller.getNotificationHistory);

router.get('/home-config', requireCatalogAdmin, controller.getHomeConfig);
router.put('/home-config', requireCatalogAdmin, controller.updateHomeConfig);

// Hero Config routes (reorder registered BEFORE :id to prevent shadowing)
router.get('/hero-configs', requireCatalogAdmin, controller.listHeroConfigs);
router.get('/hero-configs/public', requireCatalogAdmin, controller.getPublicHeroConfigs);
router.post('/hero-configs', requireCatalogAdmin, controller.createHeroConfig);
router.put('/hero-configs/reorder', requireCatalogAdmin, controller.reorderHeroConfigs);
router.post('/hero-configs/seed', requireCatalogAdmin, controller.seedDefaultHeroConfigs);
router.get('/hero-configs/:id', requireCatalogAdmin, controller.getHeroConfig);
router.put('/hero-configs/:id', requireCatalogAdmin, controller.updateHeroConfig);
router.delete('/hero-configs/:id', requireCatalogAdmin, controller.deleteHeroConfig);

// Seller applications management
router.get('/seller-applications', requireRole(ROLES.ADMIN, ROLES.OPS_ADMIN), async (req, res) => {
  const vendorService = require('../vendors/vendor.service');
  const { success } = require('../../common/response/apiResponse');
  const result = await vendorService.listApplications(req.query);
  return success(res, result);
});

router.post('/seller-applications/:id/approve', requireRole(ROLES.ADMIN, ROLES.OPS_ADMIN), async (req, res) => {
  const vendorService = require('../vendors/vendor.service');
  const { success } = require('../../common/response/apiResponse');
  try {
    const vendor = await vendorService.approveVendor(req.params.id, req.user);
    return success(res, { vendor }, 'Vendor approved successfully');
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

router.post('/seller-applications/:id/reject', requireRole(ROLES.ADMIN, ROLES.OPS_ADMIN), async (req, res) => {
  const vendorService = require('../vendors/vendor.service');
  const { success } = require('../../common/response/apiResponse');
  try {
    const vendor = await vendorService.rejectVendor(req.params.id, req.user, req.body.reason);
    return success(res, { vendor }, 'Application rejected');
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

module.exports = router;

