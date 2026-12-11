import axios from 'axios';

const normalizeApiUrl = (url) => {
  if (!url) return 'http://localhost:3000/api/v1';
  let trimmed = String(url).trim().replace(/\/+$/, '');
  if (!trimmed.endsWith('/api/v1')) {
    trimmed = `${trimmed}/api/v1`;
  }
  return trimmed;
};

const API_BASE_URL = normalizeApiUrl(import.meta.env.VITE_API_URL);

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
  timeout: 10000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('vendra_admin_token');
  if (
    token &&
    token !== 'demo-vendra-jwt-token' &&
    token !== 'null' &&
    !config.headers.Authorization
  ) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const isAuthRequest = ['/auth/google', '/auth/logout', '/auth/refresh'].some((path) =>
      error.config?.url?.includes(path)
    );
    if (error.response?.status === 401 && !isAuthRequest) {
      localStorage.removeItem('vendra_admin_token');
      localStorage.removeItem('vendra_admin_user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// ── REAL BACKEND API METHODS ──
export const api = {
  // Health
  checkHealth: async () => {
    const res = await apiClient.get('/health');
    return res.data;
  },

  // Auth
  loginWithGoogle: async ({ idToken }) => {
    const res = await apiClient.post('/auth/google', { idToken });
    return res.data?.data;
  },

  // Dashboard
  getDashboard: async () => {
    const res = await apiClient.get('/admin/dashboard');
    return res.data?.data;
  },

  // Orders
  getOrders: async (params = {}) => {
    const res = await apiClient.get('/admin/orders', { params });
    return res.data?.data;
  },
  updateOrderStatus: async (orderId, status, reason = 'Admin manual status override') => {
    const res = await apiClient.patch(`/admin/orders/${orderId}/status`, { status, reason });
    return res.data?.data;
  },
  getOrderDetail: async (orderId) => {
    const res = await apiClient.get(`/admin/orders/${orderId}/detail`);
    return res.data?.data;
  },
  processRefund: async (orderId, payload) => {
    const res = await apiClient.post(`/admin/orders/${orderId}/refund`, payload);
    return res.data?.data;
  },
  generateInvoice: async (orderId, payload) => {
    const res = await apiClient.post(`/admin/orders/${orderId}/invoice`, payload);
    return res.data?.data;
  },
  sendInvoice: async (orderId) => {
    const res = await apiClient.post(`/admin/orders/${orderId}/invoice/send`);
    return res.data?.data;
  },
  bulkUpdateOrderStatus: async (orderIds, status, reason) => {
    const res = await apiClient.patch('/admin/orders/bulk-status', { orderIds, status, reason });
    return res.data?.data;
  },
  downloadInvoice: async (orderId) => {
    const res = await apiClient.get(`/admin/orders/${orderId}/invoice/download`, { responseType: 'blob' });
    return res.data;
  },

  // Restaurants / Stores
  getRestaurants: async (params = {}) => {
    const res = await apiClient.get('/admin/restaurants', { params });
    return res.data?.data;
  },
  updateRestaurantStatus: async (restaurantId, payload) => {
    const res = await apiClient.patch(`/admin/restaurants/${restaurantId}/status`, payload);
    return res.data?.data;
  },
  createRestaurant: async (payload) => {
    const res = await apiClient.post('/restaurants', payload);
    return res.data?.data;
  },
  createVendor: async (payload) => {
    const res = await apiClient.post('/vendors', payload);
    return res.data?.data?.vendor || res.data?.data;
  },
  updateVendor: async (vendorId, payload) => {
    const res = await apiClient.patch(`/vendors/${vendorId}`, payload);
    return res.data?.data?.vendor || res.data?.data;
  },
  createVendorProduct: async (payload) => {
    const res = await apiClient.post('/catalog/items/vendor', payload);
    return res.data?.data;
  },
  updateSellerCommission: async (vendorId, payload) => {
    const res = await apiClient.patch(`/admin/sellers/${vendorId}/commission`, payload);
    return res.data?.data?.vendor;
  },
  getSellerEarnings: async (vendorId) => {
    const res = await apiClient.get(`/admin/sellers/${vendorId}/earnings`);
    return res.data?.data;
  },
  getSellerOrders: async (vendorId, params = {}) => {
    const res = await apiClient.get(`/admin/sellers/${vendorId}/orders`, { params });
    return res.data?.data;
  },
  suspendSeller: async (vendorId, reason) => {
    const res = await apiClient.post(`/admin/sellers/${vendorId}/suspend`, { reason });
    return res.data?.data?.vendor;
  },
  reactivateSeller: async (vendorId) => {
    const res = await apiClient.post(`/admin/sellers/${vendorId}/reactivate`);
    return res.data?.data?.vendor;
  },

  // Payouts, Settlements, Payments & Returns
  getPayouts: async (params = {}) => {
    const res = await apiClient.get('/admin/payouts', { params });
    return res.data?.data;
  },
  createPayout: async (payload) => {
    const res = await apiClient.post('/admin/payouts', payload);
    return res.data?.data?.settlement;
  },
  approvePayout: async (id) => {
    const res = await apiClient.post(`/admin/payouts/${id}/approve`);
    return res.data?.data?.settlement;
  },
  rejectPayout: async (id, reason) => {
    const res = await apiClient.post(`/admin/payouts/${id}/reject`, { reason });
    return res.data?.data?.settlement;
  },
  markPayoutPaid: async (id, payload) => {
    const res = await apiClient.post(`/admin/payouts/${id}/mark-paid`, payload);
    return res.data?.data?.settlement;
  },
  getPayments: async (params = {}) => {
    const res = await apiClient.get('/admin/payments', { params });
    return res.data?.data;
  },
  getReturns: async (params = {}) => {
    const res = await apiClient.get('/admin/returns', { params });
    return res.data?.data;
  },

  // Seller Applications (Onboarding)
  getSellerApplications: async (params = {}) => {
    const res = await apiClient.get('/admin/seller-applications', { params });
    return res.data?.data || res.data;
  },
  approveSellerApplication: async (id) => {
    const res = await apiClient.post(`/admin/seller-applications/${id}/approve`);
    return res.data?.data || res.data;
  },
  rejectSellerApplication: async (id, reason = 'Application does not meet platform requirements') => {
    const res = await apiClient.post(`/admin/seller-applications/${id}/reject`, { reason });
    return res.data?.data || res.data;
  },

  // Seller Products / Menu Management
  getRestaurantMenu: async (restaurantId) => {
    const res = await apiClient.get(`/admin/sellers/${restaurantId}/products`);
    return res.data?.data?.menu || [];
  },
  addRestaurantMenuItem: async (restaurantId, payload) => {
    const res = await apiClient.post(`/restaurants/${restaurantId}/menu/items`, payload);
    return res.data?.data?.item || res.data?.data;
  },
  updateRestaurantMenuItem: async (restaurantId, itemId, payload) => {
    const res = await apiClient.patch(`/restaurants/${restaurantId}/menu/items/${itemId}`, payload);
    return res.data?.data?.item || res.data?.data;
  },
  toggleRestaurantMenuItemAvailability: async (restaurantId, itemId) => {
    const res = await apiClient.patch(`/admin/sellers/${restaurantId}/products/${itemId}/toggle`);
    return res.data?.data;
  },
  deleteRestaurantMenuItem: async (restaurantId, itemId) => {
    const res = await apiClient.delete(`/admin/sellers/${restaurantId}/products/${itemId}`);
    return res.data;
  },
  addRestaurantCategory: async (restaurantId, payload) => {
    const res = await apiClient.post(`/restaurants/${restaurantId}/menu/categories`, payload);
    return res.data?.data;
  },
  deleteRestaurantCategory: async (restaurantId, categoryId) => {
    const res = await apiClient.delete(`/restaurants/${restaurantId}/menu/categories/${categoryId}`);
    return res.data;
  },

  // Categories & Catalog
  getCommerceCategories: async (includeInactive = false, vertical = null) => {
    const params = { includeInactive };
    if (vertical) params.vertical = vertical;
    const res = await apiClient.get('/catalog/categories', { params });
    return res.data?.data?.categories || [];
  },
  createCommerceCategory: async (payload) => {
    const res = await apiClient.post('/catalog/categories', { ...payload, vertical: 'commerce' });
    return res.data?.data?.category;
  },
  updateCommerceCategory: async (id, payload) => {
    const res = await apiClient.patch(`/catalog/categories/${id}`, payload);
    return res.data?.data?.category;
  },
  deleteCommerceCategory: async (id) => {
    const res = await apiClient.delete(`/catalog/categories/${id}`);
    return res.data?.data;
  },
  getCommerceProducts: async (includeUnavailable = true) => {
    const res = await apiClient.get('/catalog/admin/products', { params: { includeUnavailable } });
    return res.data?.data?.listings || [];
  },
  createCommerceProduct: async (payload) => {
    const res = await apiClient.post('/catalog/admin/products', payload);
    return res.data?.data?.listing;
  },
  updateCommerceProduct: async (listingId, payload) => {
    const res = await apiClient.patch(`/catalog/admin/products/${listingId}`, payload);
    return res.data?.data?.listing;
  },
  deleteCommerceProduct: async (listingId) => {
    const res = await apiClient.delete(`/catalog/admin/products/${listingId}`);
    return res.data?.data;
  },
  setProductGovernance: async (listingId, payload) => {
    const res = await apiClient.patch(`/catalog/admin/products/${listingId}/governance`, payload);
    return res.data?.data?.listing;
  },
  getBrands: async (includeInactive = true) => {
    const res = await apiClient.get('/catalog/brands', { params: { includeInactive } });
    return res.data?.data?.brands || [];
  },
  createBrand: async (payload) => {
    const res = await apiClient.post('/catalog/brands', payload);
    return res.data?.data?.brand;
  },
  deleteBrand: async (id) => {
    const res = await apiClient.delete(`/catalog/brands/${id}`);
    return res.data;
  },
  getCategories: async (onlyActive = false) => {
    const res = await apiClient.get('/admin/categories', { params: { onlyActive } });
    return res.data?.data?.categories || [];
  },
  createCategory: async (payload) => {
    const res = await apiClient.post('/admin/categories', payload);
    return res.data?.data?.category;
  },
  updateCategory: async (id, payload) => {
    const res = await apiClient.put(`/admin/categories/${id}`, payload);
    return res.data?.data?.category;
  },
  deleteCategory: async (id) => {
    const res = await apiClient.delete(`/admin/categories/${id}`);
    return res.data;
  },
  reorderCategories: async (items) => {
    const res = await apiClient.put('/admin/categories/reorder', { items });
    return res.data?.data?.categories;
  },

  // Menu items search / listing
  searchCatalog: async (query = '') => {
    try {
      const res = await apiClient.get('/catalog/search', { params: { q: query } });
      return res.data?.data?.items || res.data?.data || [];
    } catch {
      return [];
    }
  },

  // Users
  getUsers: async (params = {}) => {
    const res = await apiClient.get('/admin/users', { params });
    return res.data?.data;
  },
  getUserDetail: async (userId) => {
    const res = await apiClient.get(`/admin/users/${userId}/detail`);
    return res.data?.data;
  },
  updateUser: async (userId, payload) => {
    const res = await apiClient.patch(`/admin/users/${userId}`, payload);
    return res.data?.data?.user;
  },
  getAdminReviews: async (params = {}) => {
    const res = await apiClient.get('/admin/reviews', { params });
    return res.data?.data;
  },
  toggleReviewVisibility: async (id, isVisible) => {
    const res = await apiClient.patch(`/admin/reviews/${id}/visibility`, { isVisible });
    return res.data?.data?.review;
  },
  getSupportTickets: async (params = {}) => {
    const res = await apiClient.get('/support', { params });
    return res.data?.data;
  },
  replySupportTicket: async (id, text) => {
    const res = await apiClient.post(`/support/${id}/reply`, { text });
    return res.data?.data?.ticket;
  },
  updateSupportTicketStatus: async (id, status) => {
    const res = await apiClient.patch(`/support/${id}/status`, { status });
    return res.data?.data?.ticket;
  },

  // Vertical Kill Switches (Food / Grocery)
  getVerticals: async () => {
    try {
      const res = await apiClient.get('/config/verticals');
      return res.data?.data?.flags || [];
    } catch {
      return [];
    }
  },
  setVerticalMode: async (vertical, payload) => {
    const res = await apiClient.put(`/config/verticals/${vertical}`, payload);
    return res.data?.data?.flag;
  },

  // Dynamic Pricing, Surge & Fees
  getFees: async () => {
    const res = await apiClient.get('/admin/fees');
    return res.data?.data?.config;
  },
  updateFees: async (payload) => {
    const res = await apiClient.put('/admin/fees', payload);
    return res.data?.data?.config;
  },

  // Remote Config Bootstrap
  getBootstrapConfig: async () => {
    const res = await apiClient.get('/config/bootstrap');
    return res.data?.data;
  },

  // Home Screen Layout & Section Limits
  getHomeConfig: async () => {
    const res = await apiClient.get('/admin/home-config');
    return res.data?.data?.config;
  },
  updateHomeConfig: async (sections) => {
    const res = await apiClient.put('/admin/home-config', sections);
    return res.data?.data?.config;
  },

  // Notifications Broadcast
  sendNotification: async (payload) => {
    const res = await apiClient.post('/admin/notifications', payload);
    return res.data?.data;
  },
  getNotificationHistory: async (params = {}) => {
    const res = await apiClient.get('/admin/notifications', { params });
    return res.data?.data?.notifications || [];
  },

  // Master Data (Cuisines, Dietary Types, Cancellation Reasons)
  getMasters: async (type) => {
    const res = await apiClient.get(`/masters/${type}`);
    return res.data?.data || [];
  },
  createMaster: async (type, payload) => {
    const res = await apiClient.post(`/admin/masters/${type}`, payload);
    return res.data?.data;
  },
  deleteMaster: async (type, id) => {
    const res = await apiClient.delete(`/admin/masters/${type}/${id}`);
    return res.data;
  },

  // Coupons & Promo Codes
  getCoupons: async () => {
    const res = await apiClient.get('/coupons');
    return res.data?.data?.items || res.data?.data?.coupons || [];
  },
  createCoupon: async (payload) => {
    const res = await apiClient.post('/coupons', payload);
    return res.data?.data?.coupon;
  },
  toggleCoupon: async (id) => {
    const res = await apiClient.patch(`/coupons/${id}/toggle`);
    return res.data?.data?.coupon;
  },
  deleteCoupon: async (id) => {
    const res = await apiClient.delete(`/coupons/${id}`);
    return res.data;
  },

  // Promotional Banners
  getBanners: async (params = {}) => {
    const res = await apiClient.get('/banners/admin', { params });
    return res.data?.data?.banners || res.data?.data?.items || res.data?.data || [];
  },
  createBanner: async (payload) => {
    const res = await apiClient.post('/banners', payload);
    return res.data?.data?.banner;
  },
  updateBanner: async (id, payload) => {
    const res = await apiClient.patch(`/banners/${id}`, payload);
    return res.data?.data?.banner;
  },
  toggleBanner: async (id) => {
    const res = await apiClient.patch(`/banners/${id}/toggle`);
    return res.data?.data?.banner;
  },
  deleteBanner: async (id) => {
    const res = await apiClient.delete(`/banners/${id}`);
    return res.data;
  },
  reorderBanners: async (items) => {
    const res = await apiClient.put('/banners/reorder', { items });
    return res.data;
  },

  // Audit Logs
  getAuditLogs: async (params = {}) => {
    const res = await apiClient.get('/admin/audit-logs', { params });
    return res.data?.data?.logs || [];
  },

  // Quick Grocery Products
  getGroceryProducts: async (params = {}) => {
    const res = await apiClient.get('/grocery/products', {
      params: { includeUnavailable: true, includeInactive: true, limit: 100, ...params },
    });
    return res.data?.data?.products || [];
  },
  createGroceryProduct: async (payload) => {
    const res = await apiClient.post('/grocery/products', payload);
    return res.data?.data?.product;
  },
  updateGroceryProduct: async (id, payload) => {
    const res = await apiClient.patch(`/grocery/products/${id}`, payload);
    return res.data?.data?.product;
  },
  toggleGroceryProduct: async (id) => {
    const res = await apiClient.patch(`/grocery/products/${id}/availability`);
    return res.data?.data?.product;
  },
  deleteGroceryProduct: async (id) => {
    const res = await apiClient.delete(`/grocery/products/${id}`);
    return res.data;
  },
  getGroceryCategories: async () => {
    const res = await apiClient.get('/grocery/categories');
    return res.data?.data?.categories || [];
  },

  // Hero Showcase Configs
  getHeroConfigs: async (params = {}) => {
    const res = await apiClient.get('/admin/hero-configs', { params });
    return res.data?.data?.configs || [];
  },
  getHeroConfig: async (id) => {
    const res = await apiClient.get(`/admin/hero-configs/${id}`);
    return res.data?.data?.config;
  },
  createHeroConfig: async (payload) => {
    const res = await apiClient.post('/admin/hero-configs', payload);
    return res.data?.data?.config;
  },
  updateHeroConfig: async (id, payload) => {
    const res = await apiClient.put(`/admin/hero-configs/${id}`, payload);
    return res.data?.data?.config;
  },
  deleteHeroConfig: async (id) => {
    const res = await apiClient.delete(`/admin/hero-configs/${id}`);
    return res.data;
  },
  reorderHeroConfigs: async (items) => {
    const res = await apiClient.put('/admin/hero-configs/reorder', { items });
    return res.data;
  },
  seedDefaultHeroConfigs: async () => {
    const res = await apiClient.post('/admin/hero-configs/seed');
    return res.data?.data;
  },
};
