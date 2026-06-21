import { TenantPlan } from '../entities/tenant.entity';

export interface PlanLimits {
  /** Maximum messages per day */
  messagesPerDay: number;
  /** Maximum concurrent sessions */
  maxSessions: number;
  /** Rate limit: requests per minute */
  requestsPerMinute: number;
  /** Warm-up period in days for new numbers */
  warmUpDays: number;
}

export const PLAN_LIMITS: Record<TenantPlan, PlanLimits> = {
  [TenantPlan.FREE]: {
    messagesPerDay: 100,
    maxSessions: 1,
    requestsPerMinute: 20,
    warmUpDays: 7,
  },
  [TenantPlan.STARTUP]: {
    messagesPerDay: 1000,
    maxSessions: 2,
    requestsPerMinute: 60,
    warmUpDays: 7,
  },
  [TenantPlan.BUSINESS]: {
    messagesPerDay: 10000,
    maxSessions: 5,
    requestsPerMinute: 120,
    warmUpDays: 7,
  },
  [TenantPlan.SCALE]: {
    messagesPerDay: 100000,
    maxSessions: 20,
    requestsPerMinute: 300,
    warmUpDays: 7,
  },
};

/** Plan pricing in KES per month */
export interface PlanPricing {
  /** Monthly price in KES */
  priceKes: number;
  /** Monthly message limit for the subscription */
  monthlyMessageLimit: number;
  /** Overage rate per message in KES */
  overageRateKes: number;
}

export const PLAN_PRICING: Record<TenantPlan, PlanPricing> = {
  [TenantPlan.FREE]: {
    priceKes: 0,
    monthlyMessageLimit: 3000,
    overageRateKes: 0,
  },
  [TenantPlan.STARTUP]: {
    priceKes: 2500,
    monthlyMessageLimit: 30000,
    overageRateKes: 0.15,
  },
  [TenantPlan.BUSINESS]: {
    priceKes: 9500,
    monthlyMessageLimit: 300000,
    overageRateKes: 0.10,
  },
  [TenantPlan.SCALE]: {
    priceKes: 45000,
    monthlyMessageLimit: 3000000,
    overageRateKes: 0.05,
  },
};
