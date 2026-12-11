'use strict';

const { Router } = require('express');
const multer = require('multer');
const controller = require('./user.controller');
const { authenticate } = require('../../middlewares/auth.middleware');

const router = Router();
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_AVATAR_TYPES.includes(file.mimetype)) {
      return cb(new Error('Only JPEG, PNG, and WEBP images are allowed'));
    }
    return cb(null, true);
  },
});

router.use(authenticate);

router.get('/me', controller.getMe);
router.patch('/me', controller.updateMe);
router.put('/me', controller.updateMe);
router.delete('/me', controller.deleteMe);
router.post('/me/avatar', upload.single('avatar'), controller.uploadAvatar);

router.get('/me/addresses', controller.getAddresses);
router.post('/me/addresses', controller.addAddress);
router.patch('/me/addresses/:addressId', controller.updateAddress);
router.delete('/me/addresses/:addressId', controller.deleteAddress);

router.put('/me/fcm-token', controller.updateFcmToken);

router.get('/me/wishlist', controller.getWishlist);
router.post('/me/wishlist/:listingId', controller.addToWishlist);
router.delete('/me/wishlist/:listingId', controller.removeFromWishlist);

module.exports = router;
