// Path: frontend/src/utils/api.js
const DEFAULT_API_BASE_URL = 'http://localhost:5000/api';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, '');

export const BACKEND_BASE_URL = (
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  API_BASE_URL.replace(/\/api$/i, '')
).replace(/\/+$/, '');

export function getListingImageUrl(value) {
  const imageUrl = typeof value === 'string' ? value.trim() : '';
  if (
    !imageUrl ||
    imageUrl === '/placeholder-classified.svg' ||
    imageUrl === '/placeholder_classifieds.jpg'
  ) {
    return '/placeholder-classified.svg';
  }

  try {
    const parsedUrl = new URL(imageUrl);
    if (['localhost', '127.0.0.1', '0.0.0.0'].includes(parsedUrl.hostname)) {
      return `${BACKEND_BASE_URL}${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`;
    }
    return imageUrl;
  } catch {
    return `${BACKEND_BASE_URL}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
  }
}

const clearLegacySharedSession = () => {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('token');
  window.localStorage.removeItem('user');
};

const ensureTabSession = () => {
  if (typeof window === 'undefined') return;

  const tabStorage = window.sessionStorage;
  const hasTabSession = Boolean(tabStorage.getItem('token') || tabStorage.getItem('user'));
  const legacyToken = window.localStorage.getItem('token');
  const legacyUser = window.localStorage.getItem('user');

  if (!hasTabSession && legacyToken && legacyUser) {
    tabStorage.setItem('token', legacyToken);
    tabStorage.setItem('user', legacyUser);
  }
  clearLegacySharedSession();
};

const storeTabSession = (data) => {
  if (typeof window === 'undefined') return;
  if (data?.token) window.sessionStorage.setItem('token', data.token);
  if (data?.user) window.sessionStorage.setItem('user', JSON.stringify(data.user));
  clearLegacySharedSession();
};

const getToken = () => {
  if (typeof window === 'undefined') return null;
  ensureTabSession();
  return window.sessionStorage.getItem('token');
};

async function fetchAPI(endpoint, options = {}) {
  const token = getToken();
  const headers = { ...options.headers };

  if (token) headers.Authorization = `Bearer ${token}`;

  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
      cache: options.cache || 'no-store',
    });
  } catch (error) {
    throw new Error(
      `Could not connect to the Addsgo API at ${API_BASE_URL}. Check that the backend is running and NEXT_PUBLIC_API_BASE_URL is correct.`
    );
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    // Keep a predictable error message if the server returned an empty/non-JSON response.
  }

  if (!response.ok) {
    if (response.status === 401 && typeof window !== 'undefined') {
      // Keep the token so the login page can display a useful message.
    }
    throw new Error(data.error || `Request failed (${response.status})`);
  }

  return data;
}

export const api = {
  // Auth
  login: async (identifier, password) => {
    const data = await fetchAPI('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    if (data.token) storeTabSession(data);
    return data;
  },

  requestSignupOtp: async (phone) => fetchAPI('/auth/otp/signup/send', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  }),

  verifySignupOtp: async (phone, otp) => fetchAPI('/auth/otp/signup/verify', {
    method: 'POST',
    body: JSON.stringify({ phone, otp }),
  }),

  requestPasswordResetOtp: async (phone) => fetchAPI('/auth/password/forgot', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  }),

  verifyPasswordResetOtp: async (phone, otp) => fetchAPI('/auth/password/verify', {
    method: 'POST',
    body: JSON.stringify({ phone, otp }),
  }),

  resetPassword: async (phone, password) => fetchAPI('/auth/password/reset', {
    method: 'POST',
    body: JSON.stringify({ phone, password }),
  }),

  register: async (email, password, fullName, phone, contactDetails) => {
    const data = await fetchAPI('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        fullName,
        phone,
        ...contactDetails,
      }),
    });
    if (data.token) storeTabSession(data);
    return data;
  },

  updateContactDetails: async (phone, whatsappPhone, whatsappSameAsPhone) => {
    return fetchAPI('/auth/contact', {
      method: 'PUT',
      body: JSON.stringify({ phone, whatsappPhone, whatsappSameAsPhone }),
    });
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('token');
      window.sessionStorage.removeItem('user');
      clearLegacySharedSession();
    }
  },
  getFavorites: async () => {
    const data = await fetchAPI('/favorites');
    return data.favorites || [];
  },

  addFavorite: async (id) => {
    return fetchAPI(`/favorites/${encodeURIComponent(id)}`, { method: 'PUT' });
  },

  removeFavorite: async (id) => {
    return fetchAPI(`/favorites/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  getCurrentUser: () => {
    if (typeof window === 'undefined') return null;
    ensureTabSession();
    const storedUser = window.sessionStorage.getItem('user');
    if (!storedUser) return null;
    try {
      return JSON.parse(storedUser);
    } catch {
      window.sessionStorage.removeItem('user');
      window.sessionStorage.removeItem('token');
      return null;
    }
  },

  setCurrentUser: (user) => {
    if (typeof window !== 'undefined' && user) {
      ensureTabSession();
      window.sessionStorage.setItem('user', JSON.stringify(user));
    }
  },

  getMe: async () => fetchAPI('/auth/me'),

  upgradeSubscription: async () => fetchAPI('/auth/upgrade', { method: 'PUT' }),

  // Categories
  getCategories: async () => {
    const data = await fetchAPI('/categories');
    return data.categories || [];
  },

  // Listings
  getListings: async (params = {}) => {
    const queryString = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value != null && value !== '')
    ).toString();
    const data = await fetchAPI(`/listings${queryString ? `?${queryString}` : ''}`);
    return data.listings || [];
  },
  searchListings: async (params = {}) => {
    const queryString = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value != null && value !== '')
    ).toString();
    const data = await fetchAPI(`/listings${queryString ? `?${queryString}` : ''}`);
    return {
      listings: data.listings || [],
      total: Number(data.total || 0),
      page: Number(data.page || 1),
      limit: Number(data.limit || 0),
      totalPages: Number(data.totalPages || 0),
    };
  },

  getListingById: async (id) => {
    const data = await fetchAPI(`/listings/${encodeURIComponent(id)}`);
    return data.listing;
  },

  getListing: async (id) => {
    const data = await fetchAPI(`/listings/${encodeURIComponent(id)}`);
    return data.listing;
  },

  recordListingView: async (id) => fetchAPI(`/listings/${encodeURIComponent(id)}/view`, { method: 'POST' }),

  recordListingContact: async (id, channel) => fetchAPI(
    `/listings/${encodeURIComponent(id)}/contact`,
    {
      method: 'POST',
      body: JSON.stringify({ channel }),
      keepalive: true,
    }
  ),

  createListing: async (formData) => fetchAPI('/listings', {
    method: 'POST',
    body: formData,
  }),

  updateListing: async (id, formData) => fetchAPI(`/listings/${encodeURIComponent(id)}`, {
    method: 'PUT', body: formData
  }),

  renewListing: async (id) => fetchAPI(`/listings/${encodeURIComponent(id)}/renew`, {
    method: 'POST',
  }),

  deleteListing: async (id) => fetchAPI(`/listings/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getNotifications: async () => fetchAPI('/notifications'),

  getNotificationUnreadCount: async () => {
    const data = await fetchAPI('/notifications/unread-count');
    return Number(data.count) || 0;
  },

  markNotificationRead: async (id) => fetchAPI(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),

  markAllNotificationsRead: async () => fetchAPI('/notifications/read-all', { method: 'PATCH' }),

  // Messages
  getChats: async () => {
    const data = await fetchAPI('/messages/chats');
    return data.chats || [];
  },

  getMessages: async (listingId, otherUserId) => {
    const data = await fetchAPI(`/messages/${encodeURIComponent(listingId)}/${encodeURIComponent(otherUserId)}`);
    return data.messages || [];
  },

  sendMessage: async (listingId, receiverId, content) => {
    const data = await fetchAPI('/messages', {
      method: 'POST',
      body: JSON.stringify({ listing_id: listingId, receiver_id: receiverId, content }),
    });
    return data.message;
  },

  // Human support
  getSupportThreads: async () => {
    const data = await fetchAPI('/support/threads');
    return data.threads || [];
  },

  createSupportThread: async (topic, listingId, content, attachment) => {
    const body = attachment ? new FormData() : JSON.stringify({
      topic,
      listing_id: listingId,
      content,
    });
    if (attachment) {
      body.append('topic', topic);
      if (listingId) body.append('listing_id', listingId);
      body.append('content', content);
      body.append('attachment', attachment);
    }
    return fetchAPI('/support/threads', { method: 'POST', body });
  },

  getSupportMessages: async (threadId) => {
    const data = await fetchAPI(`/support/threads/${encodeURIComponent(threadId)}/messages`);
    return data;
  },

  sendSupportMessage: async (threadId, content, attachment) => {
    const body = attachment ? new FormData() : JSON.stringify({ content });
    if (attachment) {
      body.append('content', content);
      body.append('attachment', attachment);
    }
    return fetchAPI(`/support/threads/${encodeURIComponent(threadId)}/messages`, {
      method: 'POST',
      body,
    });
  },

  getSupportAttachment: async (attachmentUrl) => {
    if (!attachmentUrl?.startsWith('/support/media/')) {
      throw new Error('Invalid support attachment URL');
    }
    const token = getToken();
    const response = await fetch(`${API_BASE_URL}${attachmentUrl}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: 'no-store',
    });
    if (!response.ok) {
      let data = {};
      try {
        data = await response.json();
      } catch {
        // Use the status-based message if the API did not return JSON.
      }
      throw new Error(data.error || `Unable to load attachment (${response.status})`);
    }
    return response.blob();
  },

  requestSupportAgent: async (threadId) => fetchAPI(`/support/threads/${encodeURIComponent(threadId)}/request-agent`, {
    method: 'POST'
  }),

  // Admin
  getPendingListings: async () => {
    const data = await fetchAPI('/admin/listings/pending');
    return data.listings || [];
  },

  getAdminActiveListings: async () => {
    const data = await fetchAPI('/admin/listings/active');
    return data.listings || [];
  },

  getExpiredListings: async () => {
    const data = await fetchAPI('/admin/listings/expired');
    return data.listings || [];
  },

  getAllAds: async () => {
    const data = await fetchAPI('/admin/listings/all');
    return data.listings || [];
  },

  approveListing: async (id) => fetchAPI(`/admin/listings/${encodeURIComponent(id)}/approve`, { method: 'PATCH' }),

  rejectListing: async (id, reason) => fetchAPI(`/admin/listings/${encodeURIComponent(id)}/reject`, {
    method: 'PATCH',
    body: JSON.stringify({ reason }),
  }),

  getUsers: async () => {
    const data = await fetchAPI('/admin/users');
    return data.users || [];
  },

  getAdminUsers: async () => {
    const data = await fetchAPI('/admin/users');
    return data.users || [];
  },

  toggleUserBan: async (id) => fetchAPI(`/admin/users/${encodeURIComponent(id)}/toggle-ban`, { method: 'PATCH' }),
  toggleBanUser: async (id) => fetchAPI(`/admin/users/${encodeURIComponent(id)}/toggle-ban`, { method: 'PATCH' }),

  takedownListing: async (id) => fetchAPI(`/admin/listings/${encodeURIComponent(id)}/takedown`, { method: 'DELETE' }),

  // Admin Chats
  getAdminChats: async () => {
    const data = await fetchAPI('/admin/chats');
    return data.chats || [];
  },

  getAdminChatMessages: async (listingId, buyerId) => {
    const data = await fetchAPI(`/admin/chats/${encodeURIComponent(listingId)}/${encodeURIComponent(buyerId)}`);
    return data.messages || [];
  },

  getAdminSupportThreads: async () => {
    const data = await fetchAPI('/support/admin/threads');
    return data.threads || [];
  },

  getAdminSupportMessages: async (threadId) => {
    const data = await fetchAPI(`/support/admin/threads/${encodeURIComponent(threadId)}/messages`);
    return data;
  },

  sendAdminSupportMessage: async (threadId, content) => fetchAPI(`/support/admin/threads/${encodeURIComponent(threadId)}/messages`, {
    method: 'POST', body: JSON.stringify({ content })
  }),
};