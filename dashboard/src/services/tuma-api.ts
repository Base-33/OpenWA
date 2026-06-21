// Tuma API Service Layer
// Handles both JWT auth (tenant management) and API Key auth (v1 endpoints)

const API_BASE_URL = `${(import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')}/api`;

// =============================================================================
// Types
// =============================================================================

export interface TenantProfile {
  id: string;
  email: string;
  name: string;
  company?: string;
  createdAt: string;
}

export interface TenantApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  key?: string; // Only returned on creation
  createdAt: string;
}

export interface TumaSession {
  id: string;
  status: 'connecting' | 'qr_ready' | 'ready' | 'disconnected' | 'failed';
  phone?: string;
  createdAt: string;
}

export interface TumaMessage {
  id: string;
  to: string;
  text: string;
  direction: 'outgoing' | 'incoming';
  status: 'pending' | 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  createdAt: string;
}

export interface TumaWebhook {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
}

export interface UsageStats {
  messagesTotal: number;
  messagesToday: number;
  messagesThisWeek: number;
  messagesThisMonth: number;
  dailyBreakdown: { date: string; sent: number; received: number; failed: number }[];
}

export interface BillingPlan {
  plan: string;
  status: string;
  messagesUsed: number;
  messagesLimit: number;
  renewsAt?: string;
}

export interface Payment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  method: string;
  createdAt: string;
}

// =============================================================================
// Auth helpers
// =============================================================================

function getJwtToken(): string | null {
  return sessionStorage.getItem('tuma_jwt');
}

function getApiKey(): string | null {
  return sessionStorage.getItem('tuma_api_key');
}

export function setJwtToken(token: string): void {
  sessionStorage.setItem('tuma_jwt', token);
}

export function setTumaApiKey(key: string): void {
  sessionStorage.setItem('tuma_api_key', key);
}

export function clearTumaAuth(): void {
  sessionStorage.removeItem('tuma_jwt');
  sessionStorage.removeItem('tuma_api_key');
}

export function isAuthenticated(): boolean {
  return !!getJwtToken();
}

// =============================================================================
// Request helpers
// =============================================================================

async function jwtRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = getJwtToken();

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(url, { ...options, headers });

  if (response.status === 401) {
    clearTumaAuth();
    window.location.assign('/tuma');
    return new Promise<T>(() => {});
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

async function apiKeyRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const apiKey = getApiKey();

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(apiKey ? { 'X-API-Key': apiKey } : {}),
    ...options.headers,
  };

  const response = await fetch(url, { ...options, headers });

  if (response.status === 401) {
    // API key invalid - clear it but stay on page
    sessionStorage.removeItem('tuma_api_key');
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || 'API key is invalid or expired');
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

// =============================================================================
// Tenant Auth API (JWT)
// =============================================================================

export const tenantAuthApi = {
  register: (data: { email: string; password: string; name: string; company?: string }) =>
    jwtRequest<{ access_token: string }>('/tenant/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  login: (data: { email: string; password: string }) =>
    jwtRequest<{ access_token: string }>('/tenant/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getProfile: () => jwtRequest<TenantProfile>('/tenant/profile'),
};

// =============================================================================
// Tenant API Keys (JWT)
// =============================================================================

export const tenantApiKeysApi = {
  list: () => jwtRequest<TenantApiKey[]>('/tenant/api-keys'),

  create: (name: string) =>
    jwtRequest<TenantApiKey>('/tenant/api-keys', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  delete: (id: string) =>
    jwtRequest<void>(`/tenant/api-keys/${id}`, { method: 'DELETE' }),
};

// =============================================================================
// Sessions API (API Key)
// =============================================================================

export const tumaSessionApi = {
  connect: (name: string) =>
    apiKeyRequest<TumaSession>('/v1/sessions/connect', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  getQr: () =>
    apiKeyRequest<{ qrCode: string; status: string }>('/v1/sessions/qr'),

  getStatus: () =>
    apiKeyRequest<{ sessions: TumaSession[] }>('/v1/sessions/status'),
};

// =============================================================================
// Messages API (API Key)
// =============================================================================

export const tumaMessageApi = {
  sendText: (chatId: string, text: string) =>
    apiKeyRequest<{ messageId: string }>('/v1/messages/send-text', {
      method: 'POST',
      body: JSON.stringify({ chatId, text }),
    }),

  list: (params?: { limit?: number; offset?: number; from?: string; to?: string }) => {
    const query = new URLSearchParams();
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.offset) query.set('offset', String(params.offset));
    if (params?.from) query.set('from', params.from);
    if (params?.to) query.set('to', params.to);
    const queryStr = query.toString();
    return apiKeyRequest<{ messages: TumaMessage[]; total: number }>(`/v1/messages${queryStr ? `?${queryStr}` : ''}`);
  },
};

// =============================================================================
// Webhooks API (API Key)
// =============================================================================

export const tumaWebhookApi = {
  list: () => apiKeyRequest<{ webhooks: TumaWebhook[] }>('/v1/webhooks'),

  create: (data: { url: string; events: string[] }) =>
    apiKeyRequest<TumaWebhook>('/v1/webhooks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiKeyRequest<void>(`/v1/webhooks/${id}`, { method: 'DELETE' }),
};

// =============================================================================
// Usage API (API Key)
// =============================================================================

export const tumaUsageApi = {
  getStats: () => apiKeyRequest<UsageStats>('/v1/account/usage'),
};

// =============================================================================
// Billing API (API Key)
// =============================================================================

export const tumaBillingApi = {
  subscribe: (plan: string, phoneNumber: string) =>
    apiKeyRequest<{ message: string; status: string }>('/v1/billing/subscribe', {
      method: 'POST',
      body: JSON.stringify({ plan, phoneNumber }),
    }),

  getSubscription: () => apiKeyRequest<BillingPlan>('/v1/billing/subscription'),

  getPayments: () => apiKeyRequest<{ payments: Payment[] }>('/v1/billing/payments'),
};
