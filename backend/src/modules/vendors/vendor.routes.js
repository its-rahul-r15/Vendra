'use strict';

const { Router } = require('express');
const multer = require('multer');
const controller = require('./vendor.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const { requirePermission } = require('../../middlewares/rbac.middleware');
const { requireApprovedSeller } = require('../../middlewares/seller.middleware');
const { validate } = require('../../middlewares/validate.middleware');
const { uploadLimiter } = require('../../middlewares/rateLimiter.middleware');
const { PERMISSIONS } = require('../../common/constants/roles');
const {
  applySellerSchema,
  createSellerProductSchema,
  updateSellerProductSchema,
  sellerOrderStatusSchema,
  sellerOrderNotesSchema,
  sellerReturnDecisionSchema,
  sellerReviewReplySchema,
  updateSellerSettingsSchema,
  requestPayoutSchema,
} = require('./vendor.validation');

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// Onboarding & Application (any authenticated user)
router.post('/apply', authenticate, validate(applySellerSchema), (req, res) => controller.applyAsSeller(req, res));
router.get('/my/application', authenticate, (req, res) => controller.getMyApplication(req, res));

// Approved Seller Dashboard Endpoints (strictly scoped to req.vendor)
router.get('/my/stores', authenticate, requireApprovedSeller, (req, res) => controller.getMyStores(req, res));
router.get('/my/analytics', authenticate, requireApprovedSeller, (req, res) => controller.getMyAnalytics(req, res));

router.get('/my/products', authenticate, requireApprovedSeller, (req, res) => controller.listMyProducts(req, res));
router.post(
  '/my/products',
  authenticate,
  requireApprovedSeller,
  validate(createSellerProductSchema),
  (req, res) => controller.createMyProduct(req, res)
);
router.patch(
  '/my/products/:listingId',
  authenticate,
  requireApprovedSeller,
  validate(updateSellerProductSchema),
  (req, res) => controller.updateMyProduct(req, res)
);
router.delete('/my/products/:listingId', authenticate, requireApprovedSeller, (req, res) =>
  controller.deleteMyProduct(req, res)
);

router.post(
  '/my/upload',
  authenticate,
  requireApprovedSeller,
  uploadLimiter,
  upload.single('file'),
  (req, res) => controller.uploadMedia(req, res)
);

router.get('/my/orders', authenticate, requireApprovedSeller, (req, res) => controller.listMyOrders(req, res));
router.get('/my/orders/:orderId', authenticate, requireApprovedSeller, (req, res) =>
  controller.getMyOrderDetail(req, res)
);
router.get('/my/orders/:orderId/invoice', authenticate, requireApprovedSeller, (req, res) =>
  controller.downloadMyOrderInvoice(req, res)
);
router.get('/my/inventory/movements', authenticate, requireApprovedSeller, (req, res) =>
  controller.listMyInventoryMovements(req, res)
);
router.get('/my/questions', authenticate, requireApprovedSeller, (req, res) =>
  controller.listMyQuestions(req, res)
);
router.post('/my/questions/:questionId/answer', authenticate, requireApprovedSeller, (req, res) =>
  controller.answerMyQuestion(req, res)
);
router.patch(
  '/my/orders/:orderId/status',
  authenticate,
  requireApprovedSeller,
  validate(sellerOrderStatusSchema),
  (req, res) => controller.updateMyOrderStatus(req, res)
);
router.patch(
  '/my/orders/:orderId/notes',
  authenticate,
  requireApprovedSeller,
  validate(sellerOrderNotesSchema),
  (req, res) => controller.updateMyOrderNotes(req, res)
);

router.get('/my/returns', authenticate, requireApprovedSeller, (req, res) => controller.listMyReturns(req, res));
router.patch(
  '/my/returns/:orderId',
  authenticate,
  requireApprovedSeller,
  validate(sellerReturnDecisionSchema),
  (req, res) => controller.handleMyReturn(req, res)
);

router.get('/my/earnings', authenticate, requireApprovedSeller, (req, res) => controller.getMyEarnings(req, res));
router.get('/my/payouts', authenticate, requireApprovedSeller, (req, res) => controller.getMyPayouts(req, res));
router.post(
  '/my/payouts/request',
  authenticate,
  requireApprovedSeller,
  validate(requestPayoutSchema),
  (req, res) => controller.requestMyPayout(req, res)
);

router.get('/my/reviews', authenticate, requireApprovedSeller, (req, res) => controller.listMyReviews(req, res));
router.post(
  '/my/reviews/:reviewId/reply',
  authenticate,
  requireApprovedSeller,
  validate(sellerReviewReplySchema),
  (req, res) => controller.replyToReview(req, res)
);

router.patch(
  '/my/settings',
  authenticate,
  requireApprovedSeller,
  validate(updateSellerSettingsSchema),
  (req, res) => controller.updateMySettings(req, res)
);

// Public Storefront Reads
router.get('/', (req, res) => controller.list(req, res));
router.get('/:id', (req, res) => controller.getById(req, res));

// Admin Routes
router.get(
  '/admin/applications',
  authenticate,
  requirePermission(PERMISSIONS.VENDOR_APPROVE),
  (req, res) => controller.listApplications(req, res)
);

router.post(
  '/:id/approve',
  authenticate,
  requirePermission(PERMISSIONS.VENDOR_APPROVE),
  (req, res) => controller.approveVendor(req, res)
);

router.post(
  '/:id/reject',
  authenticate,
  requirePermission(PERMISSIONS.VENDOR_APPROVE),
  (req, res) => controller.rejectVendor(req, res)
);

router.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.VENDOR_MANAGE),
  (req, res) => controller.create(req, res)
);

router.patch(
  '/:id',
  authenticate,
  requirePermission(PERMISSIONS.VENDOR_MANAGE),
  (req, res) => controller.update(req, res)
);

router.post(
  '/:id/pause',
  authenticate,
  requirePermission(PERMISSIONS.VENDOR_MANAGE),
  (req, res) => controller.pause(req, res)
);

router.post(
  '/:id/resume',
  authenticate,
  requirePermission(PERMISSIONS.VENDOR_MANAGE),
  (req, res) => controller.resume(req, res)
);

module.exports = router;
