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
