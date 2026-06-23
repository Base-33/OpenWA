import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { UsageRecord, UsageType } from '../entities/usage-record.entity';
import { createLogger } from '../../../common/services/logger.service';

export interface UsageStats {
  messagesToday: number;
  messagesThisWeek: number;
  messagesThisMonth: number;
  apiCallsToday: number;
}

@Injectable()
export class UsageService {
  private readonly logger = createLogger('UsageService');

  constructor(
    @InjectRepository(UsageRecord, 'tenant')
    private readonly usageRepository: Repository<UsageRecord>,
  ) {}

  async record(tenantId: string, type: UsageType, sessionId?: string, metadata?: Record<string, unknown>): Promise<void> {
    const record = this.usageRepository.create({
      tenantId,
      type,
      sessionId: sessionId || null,
      metadata: metadata || null,
    });
    await this.usageRepository.save(record);
  }

  async getMessageCountToday(tenantId: string): Promise<number> {
    const startOfDay = this.getStartOfDay();
    return this.usageRepository.count({
      where: {
        tenantId,
        type: UsageType.MESSAGE_SENT,
        createdAt: MoreThanOrEqual(startOfDay),
      },
    });
  }

  async getStats(tenantId: string): Promise<UsageStats> {
    const now = new Date();
    const startOfDay = this.getStartOfDay();
    const startOfWeek = this.getStartOfWeek(now);
    const startOfMonth = this.getStartOfMonth(now);

    const [messagesToday, messagesThisWeek, messagesThisMonth, apiCallsToday] = await Promise.all([
      this.usageRepository.count({
        where: {
          tenantId,
          type: UsageType.MESSAGE_SENT,
          createdAt: MoreThanOrEqual(startOfDay),
        },
      }),
      this.usageRepository.count({
        where: {
          tenantId,
          type: UsageType.MESSAGE_SENT,
          createdAt: MoreThanOrEqual(startOfWeek),
        },
      }),
      this.usageRepository.count({
        where: {
          tenantId,
          type: UsageType.MESSAGE_SENT,
          createdAt: MoreThanOrEqual(startOfMonth),
        },
      }),
      this.usageRepository.count({
        where: {
          tenantId,
          type: UsageType.API_CALL,
          createdAt: MoreThanOrEqual(startOfDay),
        },
      }),
    ]);

    return { messagesToday, messagesThisWeek, messagesThisMonth, apiCallsToday };
  }

  private getStartOfDay(): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private getStartOfWeek(now: Date): Date {
    const d = new Date(now);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday as start of week
    d.setDate(diff);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private getStartOfMonth(now: Date): Date {
    const d = new Date(now.getFullYear(), now.getMonth(), 1);
    d.setHours(0, 0, 0, 0);
    return d;
  }
}
