'use strict';

const { Router } = require('express');
const Coupon = require('./coupon.model');
const couponService = require('./coupon.service');
const { success } = require('../../common/response/apiResponse');
const { authenticate, optionalAuthenticate } = require('../../middlewares/auth.middleware');
const { requireRole } = require('../../middlewares/rbac.middleware');
const { ROLES } = require('../../common/constants/roles');

const router = Router();

router.post('/validate', authenticate, async (req, res) => {
  const { code, cartTotal, restaurantId, vendorId } = req.body;
  const { coupon, discountAmount } = await couponService.validateCoupon(
    code,
    req.user.id,
    cartTotal,
    vendorId || restaurantId || null
  );
  success(res, { coupon: { code: coupon.code, discountAmount }, discountAmount }, 'Coupon valid');
});

router.get('/active', optionalAuthenticate, async (req, res) => {
  const now = new Date();
  const query = {
    isActive: true,
    expiresAt: { $gt: now },
  };
  const storeId = req.query.vendorId || req.query.restaurantId;
  if (storeId) {
    query.$or = [
      { vendorId: storeId },
      { restaurantId: storeId },
      { vendorId: null, restaurantId: null },
      { vendorId: { $exists: false }, restaurantId: { $exists: false } },
    ];
  }
  const coupons = await Coupon.find(query).sort({ createdAt: -1 });
  success(res, { coupons, items: coupons });
});

router.get('/', authenticate, requireRole(ROLES.ADMIN), async (_req, res) => {
  const coupons = await Coupon.find().sort({ createdAt: -1 });
  success(res, { items: coupons });
});

router.post('/', authenticate, requireRole(ROLES.ADMIN), async (req, res) => {
  const coupon = await couponService.createCoupon(req.body);
  success(res, { coupon }, 'Coupon created', 201);
});

router.patch('/:id/toggle', authenticate, requireRole(ROLES.ADMIN), async (req, res) => {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) {
    return res.status(404).json({ success: false, message: 'Coupon not found' });
  }
  coupon.isActive = !coupon.isActive;
  await coupon.save();
  success(res, { coupon }, `Coupon ${coupon.isActive ? 'activated' : 'deactivated'}`);
});

router.delete('/:id', authenticate, requireRole(ROLES.ADMIN), async (req, res) => {
  const coupon = await Coupon.findByIdAndDelete(req.params.id);
  if (!coupon) {
    return res.status(404).json({ success: false, message: 'Coupon not found' });
  }
  success(res, { coupon }, 'Coupon deleted successfully');
});

module.exports = router;

