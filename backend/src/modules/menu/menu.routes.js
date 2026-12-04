'use strict';

const { Router } = require('express');
const controller = require('./menu.controller');
const { authenticate, optionalAuthenticate } = require('../../middlewares/auth.middleware');
const { requireRole } = require('../../middlewares/rbac.middleware');
const { verifyStoreParamOwnership } = require('../../middlewares/seller.middleware');
const { ROLES } = require('../../common/constants/roles');

const router = Router({ mergeParams: true });

router.get('/', optionalAuthenticate, controller.getMenu);

router.post('/categories', authenticate, requireRole(ROLES.RESTAURANT_OWNER, ROLES.ADMIN), verifyStoreParamOwnership('restaurantId'), controller.addCategory);
router.patch('/categories/:categoryId', authenticate, requireRole(ROLES.RESTAURANT_OWNER, ROLES.ADMIN), verifyStoreParamOwnership('restaurantId'), controller.updateCategory);
router.delete('/categories/:categoryId', authenticate, requireRole(ROLES.RESTAURANT_OWNER, ROLES.ADMIN), verifyStoreParamOwnership('restaurantId'), controller.deleteCategory);

router.post('/items', authenticate, requireRole(ROLES.RESTAURANT_OWNER, ROLES.ADMIN), verifyStoreParamOwnership('restaurantId'), controller.addItem);
router.patch('/items/:itemId', authenticate, requireRole(ROLES.RESTAURANT_OWNER, ROLES.ADMIN), verifyStoreParamOwnership('restaurantId'), controller.updateItem);
router.patch('/items/:itemId/availability', authenticate, requireRole(ROLES.RESTAURANT_OWNER, ROLES.ADMIN), verifyStoreParamOwnership('restaurantId'), controller.toggleAvailability);
router.delete('/items/:itemId', authenticate, requireRole(ROLES.RESTAURANT_OWNER, ROLES.ADMIN), verifyStoreParamOwnership('restaurantId'), controller.deleteItem);

module.exports = router;
