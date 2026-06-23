import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantPlan } from '../entities/tenant.entity';
import { PLAN_LIMITS } from '../constants/plans';
import { UsageService } from './usage.service';
import { createLogger } from '../../../common/services/logger.service';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimiterService {
  private readonly logger = createLogger('RateLimiterService');

  /**
   * In-memory per-minute rate counters keyed by tenantId.
   *
   * LIMITATION: These counters are process-local. They reset on restart and are not
   * shared across instances in a horizontally scaled deployment. This means:
   * - After a restart, per-minute limits reset silently.
   * - With N instances behind a load balancer, effective burst rate is multiplied by N.
   * The daily limit check (via UsageService DB query) is persistent and survives restarts.
   * TODO: Migrate to Redis-backed counters when QUEUE_ENABLED=true / Redis is available.
   */
  private readonly minuteCounters = new Map<string, RateLimitEntry>();

  constructor(private readonly usageService: UsageService) {}

  /**
   * Check if the tenant has exceeded their daily message limit.
   * Throws 429 if rate limit is exceeded.
   * Returns the current daily message count for reuse by callers.
   */
  async checkDailyLimit(tenantId: string, plan: TenantPlan): Promise<number> {
    const limits = PLAN_LIMITS[plan];
    const messagesToday = await this.usageService.getMessageCountToday(tenantId);

    if (messagesToday >= limits.messagesPerDay) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Daily message limit reached (${limits.messagesPerDay} messages/day for ${plan} plan)`,
          limit: limits.messagesPerDay,
          used: messagesToday,
          resetsAt: this.getEndOfDay().toISOString(),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return messagesToday;
  }

  /**
   * Check per-minute rate limit using in-memory counters.
   * Throws 429 if rate limit is exceeded.
   */
  checkMinuteLimit(tenantId: string, plan: TenantPlan): void {
    const limits = PLAN_LIMITS[plan];
    const now = Date.now();

    const entry = this.minuteCounters.get(tenantId);
    if (!entry || now >= entry.resetAt) {
      // Start a new window
      this.minuteCounters.set(tenantId, { count: 1, resetAt: now + 60_000 });
      return;
    }

    entry.count += 1;
    if (entry.count > limits.requestsPerMinute) {
      const retryAfterMs = entry.resetAt - now;
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Rate limit exceeded (${limits.requestsPerMinute} requests/minute for ${plan} plan)`,
          limit: limits.requestsPerMinute,
          retryAfterMs,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private getEndOfDay(): Date {
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d;
  }
}
