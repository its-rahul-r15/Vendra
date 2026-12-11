'use strict';

const { Router } = require('express');
const controller = require('./catalog.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const { requirePermission, requireRole } = require('../../middlewares/rbac.middleware');
const { PERMISSIONS, ROLES } = require('../../common/constants/roles');

const router = Router();
const requireCatalogAdmin = requireRole(ROLES.ADMIN, ROLES.CATALOG_ADMIN);

// Public read endpoints
router.get('/categories', (req, res) => controller.getCategories(req, res));
router.get('/categories/tree', (req, res) => controller.getCategoriesTree(req, res));
router.get('/search', (req, res) => controller.search(req, res));
router.get('/products/:listingId', (req, res) => controller.getListing(req, res));
router.get('/products/:listingId/questions', (req, res) => controller.listProductQuestions(req, res));
router.post('/products/:listingId/questions', authenticate, (req, res) => controller.askProductQuestion(req, res));

// Public hero configs for home page
router.get('/hero-configs', (req, res) => controller.getPublicHeroConfigs(req, res));

router.get(
  '/admin/products',
  authenticate,
  requireCatalogAdmin,
  (req, res) => controller.listCommerceProducts(req, res)
);
router.post(
  '/admin/products',
  authenticate,
  requireCatalogAdmin,
  (req, res) => controller.createCommerceProduct(req, res)
);
router.patch(
  '/admin/products/:listingId',
  authenticate,
  requireCatalogAdmin,
  (req, res) => controller.updateCommerceProduct(req, res)
);
router.delete(
  '/admin/products/:listingId',
  authenticate,
  requireCatalogAdmin,
  (req, res) => controller.deleteCommerceProduct(req, res)
);
router.patch(
  '/admin/products/:listingId/governance',
  authenticate,
  requireCatalogAdmin,
  (req, res) => controller.setProductGovernance(req, res)
);

// Brands
router.get('/brands', (req, res) => controller.listBrands(req, res));
router.post('/brands', authenticate, requireCatalogAdmin, (req, res) => controller.createBrand(req, res));
router.patch('/brands/:id', authenticate, requireCatalogAdmin, (req, res) => controller.updateBrand(req, res));
router.delete('/brands/:id', authenticate, requireCatalogAdmin, (req, res) => controller.deleteBrand(req, res));

// Admin master data and ownership-checked vendor writes
router.post(
  '/categories',
  authenticate,
  requireCatalogAdmin,
  (req, res) => controller.createCategory(req, res)
);

router.patch(
  '/categories/:id',
  authenticate,
  requireCatalogAdmin,
  (req, res) => controller.updateCategory(req, res)
);

router.delete(
  '/categories/:id',
  authenticate,
  requireCatalogAdmin,
  (req, res) => controller.deleteCategory(req, res)
);

router.post(
  '/items/master',
  authenticate,
  requireCatalogAdmin,
  (req, res) => controller.createMasterItem(req, res)
);

router.post(
  '/items/vendor',
  authenticate,
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  (req, res) => controller.createVendorItem(req, res)
);

router.post(
  '/listings',
  authenticate,
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  (req, res) => controller.createListing(req, res)
);

router.patch(
  '/listings/:id',
  authenticate,
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  (req, res) => controller.updateListing(req, res)
);

module.exports = router;
