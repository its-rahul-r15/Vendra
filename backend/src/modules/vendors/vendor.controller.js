'use strict';

const vendorService = require('./vendor.service');
const { formatResponse } = require('../../common/response');
const { uploadImage } = require('../../integrations/r2.client');
const { BusinessError, ValidationError } = require('../../common/errors');
const ERROR_CODES = require('../../common/constants/errorCodes');

class VendorController {
  async list(req, res) {
    const { vertical, type, isOpen, page, limit, lat, lng, radiusM } = req.query;
    const result = await vendorService.list({
      vertical,
      type,
      isOpen: isOpen === 'true' ? true : isOpen === 'false' ? false : undefined,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      lat,
      lng,
      radiusM,
    });
    return res.json(formatResponse(result));
  }

  async getById(req, res) {
    const vendor = await vendorService.getById(req.params.id);
    return res.json(formatResponse({ vendor }));
  }

  async create(req, res) {
    const vendor = await vendorService.create(req.body, req.user);
    return res.status(201).json(formatResponse({ vendor }));
  }

  async update(req, res) {
    const vendor = await vendorService.update(req.params.id, req.body, req.user);
    return res.json(formatResponse({ vendor }));
  }

  async pause(req, res) {
    const { pausedUntil, pauseReason } = req.body;
    const vendor = await vendorService.pauseVendor(req.params.id, {
      pausedUntil,
      pauseReason,
      actor: req.user,
    });
    return res.json(formatResponse({ vendor }));
  }

  async resume(req, res) {
    const vendor = await vendorService.resumeVendor(req.params.id, req.user);
    return res.json(formatResponse({ vendor }));
  }

  async applyAsSeller(req, res) {
    const vendor = await vendorService.applyAsSeller(req.user.id, req.body);
    return res.status(201).json(formatResponse({ vendor }, 'Application submitted successfully'));
  }

  async listApplications(req, res) {
    const { status = 'pending', page, limit } = req.query;
    const result = await vendorService.listApplications({
      status,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
    });
    return res.json(formatResponse(result));
  }

  async getMyApplication(req, res) {
    const vendor = await vendorService.getMyApplication(req.user.id);
    return res.json(formatResponse({ vendor }));
  }

  async approveVendor(req, res) {
    const vendor = await vendorService.approveVendor(req.params.id, req.user);
    return res.json(formatResponse({ vendor }, 'Vendor approved successfully'));
  }

  async rejectVendor(req, res) {
    const { reason } = req.body;
    const vendor = await vendorService.rejectVendor(req.params.id, req.user, reason);
    return res.json(formatResponse({ vendor }, 'Vendor application rejected'));
  }

  // ── Seller Dashboard Endpoints ────────────────────────────────────

  async getMyStores(req, res) {
    const stores = await vendorService.getMyStores(req.user.id);
    return res.json(formatResponse({ stores }));
  }

  async getMyAnalytics(req, res) {
    const analytics = await vendorService.getSellerAnalytics(req.vendor, req.query);
    return res.json(formatResponse(analytics));
  }

  async listMyProducts(req, res) {
    const result = await vendorService.listSellerProducts(req.vendor, req.query);
    return res.json(formatResponse(result));
  }

  async createMyProduct(req, res) {
    const product = await vendorService.createSellerProduct(req.vendor, req.body, req.user);
    return res.status(201).json(formatResponse({ product }, 'Product created'));
  }

  async updateMyProduct(req, res) {
    const product = await vendorService.updateSellerProduct(req.vendor, req.params.listingId, req.body, req.user);
    return res.json(formatResponse({ product }, 'Product updated'));
  }

  async deleteMyProduct(req, res) {
    const result = await vendorService.deleteSellerProduct(req.vendor, req.params.listingId, req.user);
    return res.json(formatResponse(result, 'Product archived'));
  }

  async uploadMedia(req, res) {
    if (!req.file) {
      throw new ValidationError('No file uploaded');
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(req.file.mimetype)) {
      throw new ValidationError('Only JPEG, PNG, WEBP images or PDF documents are supported');
    }

    const folder = `ftafat/vendors/${req.vendor._id}`;
    const { url, key } = await uploadImage(req.file.buffer, {
      folder,
      contentType: req.file.mimetype,
    });

    if (!url) {
      throw new BusinessError(
        'Cloudflare R2 storage is not configured on the server. Paste an image URL instead or configure R2_* env vars.',
        ERROR_CODES.INTERNAL_ERROR,
        503
      );
    }

    return res.status(201).json(formatResponse({ url, key }, 'File uploaded'));
  }

  async listMyOrders(req, res) {
    const result = await vendorService.listSellerOrders(req.vendor, req.query);
    return res.json(formatResponse(result));
  }

  async getMyOrderDetail(req, res) {
    const order = await vendorService.getSellerOrderDetail(req.vendor, req.params.orderId);
    return res.json(formatResponse({ order }));
  }

  async updateMyOrderStatus(req, res) {
    const order = await vendorService.updateSellerOrderStatus(req.vendor, req.params.orderId, req.body, req.user);
    return res.json(formatResponse({ order }, 'Order status updated'));
  }

  async updateMyOrderNotes(req, res) {
    const order = await vendorService.updateSellerOrderNotes(req.vendor, req.params.orderId, req.body.sellerNotes);
    return res.json(formatResponse({ order }, 'Order notes saved'));
  }

  async listMyReturns(req, res) {
    const result = await vendorService.listSellerReturns(req.vendor, req.query);
    return res.json(formatResponse(result));
  }

  async handleMyReturn(req, res) {
    const order = await vendorService.handleSellerReturnDecision(req.vendor, req.params.orderId, req.body, req.user);
    return res.json(formatResponse({ order }, 'Return request updated'));
  }

  async getMyEarnings(req, res) {
    const result = await vendorService.getSellerEarnings(req.vendor, req.query);
    return res.json(formatResponse(result));
  }

  async getMyPayouts(req, res) {
    const result = await vendorService.getSellerPayouts(req.vendor, req.query);
    return res.json(formatResponse(result));
  }

  async requestMyPayout(req, res) {
    const settlement = await vendorService.requestSellerPayout(req.vendor, req.body, req.user);
    return res.status(201).json(formatResponse({ settlement }, 'Payout request submitted'));
  }

  async listMyReviews(req, res) {
    const result = await vendorService.listSellerReviews(req.vendor, req.query);
    return res.json(formatResponse(result));
  }

  async replyToReview(req, res) {
    const review = await vendorService.replyToReview(req.vendor, req.params.reviewId, req.body.text, req.user);
    return res.json(formatResponse({ review }, 'Reply posted'));
  }

  async updateMySettings(req, res) {
    const vendor = await vendorService.updateSellerSettings(req.vendor, req.body, req.user);
    return res.json(formatResponse({ vendor }, 'Store settings updated'));
  }

  async downloadMyOrderInvoice(req, res) {
    const { pdfBuffer, order } = await vendorService.getSellerOrderInvoicePdf(req.vendor, req.params.orderId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="invoice-${order.invoice?.invoiceNumber || order.orderNumber}.pdf"`
    );
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  }

  async listMyInventoryMovements(req, res) {
    const result = await vendorService.getSellerInventoryMovements(req.vendor, req.query);
    return res.json(formatResponse(result));
  }

  async listMyQuestions(req, res) {
    const result = await vendorService.listSellerQuestions(req.vendor, req.query);
    return res.json(formatResponse(result));
  }

  async answerMyQuestion(req, res) {
    const question = await vendorService.answerSellerQuestion(
      req.vendor,
      req.params.questionId,
      req.body?.text,
      req.user
    );
    return res.json(formatResponse({ question }, 'Answer posted'));
  }
}

module.exports = new VendorController();
