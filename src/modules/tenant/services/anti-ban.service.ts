import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'crypto';
import { TenantSession } from '../entities/tenant-session.entity';
import { PLAN_LIMITS } from '../constants/plans';
import { TenantPlan } from '../entities/tenant.entity';
import { createLogger } from '../../../common/services/logger.service';

/** Deduplication window in milliseconds (60 seconds) */
const DEDUP_WINDOW_MS = 60_000;

/** Maximum entries in the dedup map before pruning */
const DEDUP_MAX_ENTRIES = 10_000;

@Injectable()
export class AntiBanService {
  private readonly logger = createLogger('AntiBanService');

  /**
   * Map of message hash -> timestamp for deduplication.
   *
   * LIMITATION: This map is process-local. Deduplication state is lost on restart and
   * is not shared across horizontally scaled instances. Under multiple instances, the
   * same message can pass if it hits different instances within the dedup window.
   * TODO: Migrate to Redis-backed deduplication when Redis is available.
   */
  private readonly recentMessages = new Map<string, number>();

  constructor(
    @InjectRepository(TenantSession, 'tenant')
    private readonly tenantSessionRepository: Repository<TenantSession>,
  ) {}

  /**
   * Check warm-up mode for new sessions.
   * New numbers have a gradual rate increase over the first 7 days.
   * Returns the effective daily limit considering warm-up.
   */
  getWarmUpLimit(sessionCreatedAt: Date, plan: TenantPlan): number {
    const limits = PLAN_LIMITS[plan];
    const daysSinceCreation = Math.floor((Date.now() - sessionCreatedAt.getTime()) / (24 * 60 * 60 * 1000));

    if (daysSinceCreation >= limits.warmUpDays) {
      return limits.messagesPerDay;
    }

    // Gradual increase: start at 10% on day 0, increase linearly to 100% by warmUpDays
    const warmUpFraction = Math.min(1, 0.1 + (0.9 * daysSinceCreation) / limits.warmUpDays);
    return Math.floor(limits.messagesPerDay * warmUpFraction);
  }

  /**
   * Check if a message is a duplicate (same recipient + body within 60s).
   * Throws BadRequestException if duplicate is detected.
   */
  checkDuplicateMessage(recipient: string, body: string): void {
    const hash = this.hashMessage(recipient, body);
    const now = Date.now();

    const lastSent = this.recentMessages.get(hash);
    if (lastSent && now - lastSent < DEDUP_WINDOW_MS) {
      throw new BadRequestException(
        'Duplicate message detected. The same message was sent to this recipient within the last 60 seconds.',
      );
    }

    // Prune old entries if map is too large
    if (this.recentMessages.size >= DEDUP_MAX_ENTRIES) {
      this.pruneExpiredEntries(now);
    }

    // Record this message
    this.recentMessages.set(hash, now);
  }

  /**
   * Validate that a contact exists before sending.
   * This is a best-effort check - returns true if validation cannot be performed.
   */
  async validateContact(chatId: string): Promise<boolean> {
    // For group chats, skip validation (groups always exist from the sender's perspective)
    if (chatId.endsWith('@g.us')) {
      return true;
    }

    // For individual chats, the phone number format check is sufficient
    // Real contact validation would require the WhatsApp engine, which is done at send time
    const phoneRegex = /^\d{7,15}@(c\.us|s\.whatsapp\.net)$/;
    if (!phoneRegex.test(chatId)) {
      throw new BadRequestException(
        `Invalid chat ID format: ${chatId}. Expected format: <phone>@c.us or <phone>@s.whatsapp.net`,
      );
    }

    return true;
  }

  private hashMessage(recipient: string, body: string): string {
    return createHash('sha256').update(`${recipient}:${body}`).digest('hex');
  }

  private pruneExpiredEntries(now: number): void {
    for (const [hash, timestamp] of this.recentMessages) {
      if (now - timestamp >= DEDUP_WINDOW_MS) {
        this.recentMessages.delete(hash);
      }
    }
  }
}
