'use strict';

const { Router } = require('express');
const reviewService = require('./review.service');
const { success } = require('../../common/response/apiResponse');
const { authenticate } = require('../../middlewares/auth.middleware');

const router = Router();

router.post('/', authenticate, async (req, res) => {
  const review = await reviewService.createReview(req.user.id, req.body);
  success(res, { review }, 'Review submitted', 201);
});

router.get('/mine', authenticate, async (req, res) => {
  const { reviews, meta } = await reviewService.getUserReviews(req.user.id, req.query);
  success(res, { reviews }, 'Your reviews retrieved', 200, meta);
});

router.get('/restaurant/:restaurantId', async (req, res) => {
  const { reviews, meta } = await reviewService.getRestaurantReviews(req.params.restaurantId, req.query);
  success(res, { reviews }, 'Reviews retrieved', 200, meta);
});

router.get('/product/:listingId', async (req, res) => {
  const { reviews, stats, meta } = await reviewService.getProductReviews(req.params.listingId, req.query);
  success(res, { reviews, stats }, 'Product reviews retrieved', 200, meta);
});

module.exports = router;
