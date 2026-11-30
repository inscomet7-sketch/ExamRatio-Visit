import { getCachedFirebaseIdToken } from '../lib/firebase.ts';
import { getOrCreateClientId } from './aiClient.ts';
import type {
  AiQuotaInfo,
  MockBoard,
  PaymentGatewayStatus,
  PaymentOrderStatus,
  SubscriptionPlan,
  SubscriptionPlanId,
  SubscriptionSnapshot,
  UpiAppId,
} from '../types/exam.ts';

function buildHeaders(token?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-ExamRatio-Client': getOrCreateClientId(),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const fbToken = getCachedFirebaseIdToken();
  if (fbToken) {
    headers['X-Firebase-Id-Token'] = fbToken;
  }
  return headers;
}

export class SubscriptionApiError extends Error {
  status: number;
  code?: string;
  subscription?: SubscriptionSnapshot;
  missingCredentials?: string[];

  constructor(
    message: string,
    status: number,
    code?: string,
    subscription?: SubscriptionSnapshot,
    missingCredentials?: string[]
  ) {
    super(message);
    this.name = 'SubscriptionApiError';
    this.status = status;
    this.code = code;
    this.subscription = subscription;
    this.missingCredentials = missingCredentials;
  }
}

export interface SubscriptionStatusResponse {
  subscription: SubscriptionSnapshot;
  plans: SubscriptionPlan[];
  paymentGateway: PaymentGatewayStatus;
}

export async function fetchSubscriptionStatus(
  token?: string | null
): Promise<SubscriptionStatusResponse> {
  const res = await fetch('/api/subscription/status', {
    headers: buildHeaders(token),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new SubscriptionApiError(
      data?.error || 'Failed to load subscription status.',
      res.status,
      data?.code
    );
  }
  return data as SubscriptionStatusResponse;
}

export interface CreateOrderResponse {
  orderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
  merchantUpiId?: string;
  upiApp?: UpiAppId;
  plan: SubscriptionPlan;
}

export async function createSubscriptionOrder(
  planId: SubscriptionPlanId,
  token?: string | null,
  upiApp?: UpiAppId
): Promise<CreateOrderResponse> {
  const res = await fetch('/api/subscription/create-order', {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify({ planId, upiApp }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new SubscriptionApiError(
      data?.error || 'Unable to create payment order.',
      res.status,
      data?.code,
      undefined,
      Array.isArray(data?.missingCredentials) ? (data.missingCredentials as string[]) : undefined
    );
  }
  return data as CreateOrderResponse;
}

export async function verifySubscriptionPayment(
  payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
  token?: string | null
): Promise<{
  verified: boolean;
  status?: PaymentOrderStatus;
  subscription: SubscriptionSnapshot;
  quota: AiQuotaInfo;
}> {
  const res = await fetch('/api/subscription/verify-payment', {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 202) {
    throw new SubscriptionApiError(
      data?.error || 'Payment verification failed.',
      res.status,
      data?.code,
      data?.subscription as SubscriptionSnapshot | undefined
    );
  }
  if (res.status === 202) {
    throw new SubscriptionApiError(
      data?.error || 'Payment is still awaiting confirmation.',
      202,
      'PAYMENT_PENDING',
      data?.subscription as SubscriptionSnapshot | undefined
    );
  }
  return data as {
    verified: boolean;
    status?: PaymentOrderStatus;
    subscription: SubscriptionSnapshot;
    quota: AiQuotaInfo;
  };
}

export async function verifyPaymentLinkPayment(
  payload: {
    paymentId: string;
    planId?: SubscriptionPlanId;
    email?: string;
  },
  token?: string | null
): Promise<{
  verified: boolean;
  alreadyProcessed?: boolean;
  paymentId: string;
  planId: SubscriptionPlanId;
  subscription: SubscriptionSnapshot;
  quota?: AiQuotaInfo;
  message?: string;
}> {
  const res = await fetch('/api/subscription/verify-payment-link', {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new SubscriptionApiError(
      data?.error || 'Could not verify Razorpay Payment ID.',
      res.status,
      data?.code,
      data?.subscription as SubscriptionSnapshot | undefined
    );
  }
  return data as {
    verified: boolean;
    alreadyProcessed?: boolean;
    paymentId: string;
    planId: SubscriptionPlanId;
    subscription: SubscriptionSnapshot;
    quota?: AiQuotaInfo;
    message?: string;
  };
}

export async function markOrderPending(
  orderId: string,
  token?: string | null
): Promise<{ status: PaymentOrderStatus; subscription: SubscriptionSnapshot }> {
  const res = await fetch('/api/subscription/payment-pending', {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify({ orderId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new SubscriptionApiError(data?.error || 'Unable to update order state.', res.status, data?.code);
  }
  return data as { status: PaymentOrderStatus; subscription: SubscriptionSnapshot };
}

export async function markOrderFailed(
  orderId: string,
  reason: string,
  paymentId?: string | null,
  token?: string | null
): Promise<{ status: PaymentOrderStatus; subscription: SubscriptionSnapshot }> {
  const res = await fetch('/api/subscription/payment-failed', {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify({ orderId, reason, paymentId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new SubscriptionApiError(data?.error || 'Unable to record payment failure.', res.status, data?.code);
  }
  return data as { status: PaymentOrderStatus; subscription: SubscriptionSnapshot };
}

export async function fetchOrderStatus(
  orderId: string,
  token?: string | null
): Promise<{
  orderId: string;
  status: PaymentOrderStatus;
  paymentId: string | null;
  failureReason: string | null;
  upiApp: UpiAppId | null;
  subscription: SubscriptionSnapshot;
  quota?: AiQuotaInfo;
}> {
  const res = await fetch(`/api/subscription/order/${encodeURIComponent(orderId)}`, {
    headers: buildHeaders(token),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new SubscriptionApiError(data?.error || 'Failed to check order status.', res.status, data?.code);
  }
  return data as {
    orderId: string;
    status: PaymentOrderStatus;
    paymentId: string | null;
    failureReason: string | null;
    upiApp: UpiAppId | null;
    subscription: SubscriptionSnapshot;
    quota?: AiQuotaInfo;
  };
}

export async function cancelSubscription(
  token?: string | null
): Promise<{ subscription: SubscriptionSnapshot; quota: AiQuotaInfo }> {
  const res = await fetch('/api/subscription/cancel', {
    method: 'POST',
    headers: buildHeaders(token),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new SubscriptionApiError(
      data?.error || 'Failed to update subscription.',
      res.status,
      data?.code
    );
  }
  return data as { subscription: SubscriptionSnapshot; quota: AiQuotaInfo };
}

export async function authorizeMockTest(
  board: MockBoard,
  token?: string | null
): Promise<{
  allowed: boolean;
  isPremium: boolean;
  board: MockBoard;
  mockToken?: string;
  subscription: SubscriptionSnapshot;
}> {
  const res = await fetch('/api/mocks/authorize', {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify({ board }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new SubscriptionApiError(
      data?.error || 'Free mock test limit reached.',
      res.status,
      data?.code,
      data?.subscription as SubscriptionSnapshot | undefined
    );
  }
  return data as {
    allowed: boolean;
    isPremium: boolean;
    board: MockBoard;
    mockToken?: string;
    subscription: SubscriptionSnapshot;
  };
}

export interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  method?: string;
  config?: Record<string, unknown>;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color?: string;
  };
  handler: (response: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => {
      open: () => void;
      on?: (event: string, cb: (payload: { error?: { description?: string; reason?: string; metadata?: { payment_id?: string } } }) => void) => void;
    };
  }
}

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}
