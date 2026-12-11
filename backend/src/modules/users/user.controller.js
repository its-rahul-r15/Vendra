'use strict';

const userService = require('./user.service');
const { success } = require('../../common/response/apiResponse');
const { StatusCodes } = require('http-status-codes');

async function getMe(req, res) {
  const user = await userService.getProfile(req.user.id);
  success(res, { user });
}

async function updateMe(req, res) {
  const user = await userService.updateProfile(req.user.id, req.body);
  success(res, { user }, 'Profile updated');
}

async function uploadAvatar(req, res) {
  if (!req.file) {
    return res.status(StatusCodes.BAD_REQUEST).json({ success: false, message: 'No file uploaded' });
  }
  const user = await userService.updateAvatar(req.user.id, req.file.buffer);
  success(res, { avatar: user.avatar }, 'Avatar updated');
}

async function getAddresses(req, res) {
  const addresses = await userService.getAddresses(req.user.id);
  success(res, { addresses });
}

async function addAddress(req, res) {
  const address = await userService.addAddress(req.user.id, req.body);
  success(res, { address }, 'Address added', StatusCodes.CREATED);
}

async function updateAddress(req, res) {
  const address = await userService.updateAddress(req.user.id, req.params.addressId, req.body);
  success(res, { address }, 'Address updated');
}

async function deleteAddress(req, res) {
  await userService.deleteAddress(req.user.id, req.params.addressId);
  success(res, null, 'Address deleted');
}

async function updateFcmToken(req, res) {
  await userService.updateFcmToken(req.user.id, req.body.fcmToken);
  success(res, null, 'FCM token updated');
}

async function deleteMe(req, res) {
  await userService.deleteProfile(req.user.id);
  success(res, null, 'Account deactivated successfully');
}

async function getWishlist(req, res) {
  const wishlist = await userService.getWishlist(req.user.id);
  success(res, { wishlist });
}

async function addToWishlist(req, res) {
  const wishlist = await userService.addToWishlist(req.user.id, req.params.listingId);
  success(res, { wishlist }, 'Added to wishlist');
}

async function removeFromWishlist(req, res) {
  const wishlist = await userService.removeFromWishlist(req.user.id, req.params.listingId);
  success(res, { wishlist }, 'Removed from wishlist');
}

module.exports = {
  getMe,
  updateMe,
  uploadAvatar,
  getAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  updateFcmToken,
  deleteMe,
  getWishlist,
  addToWishlist,
  removeFromWishlist,
};
