import { Controller, Get, UseGuards, NotFoundException } from '@nestjs/common';
import { Public } from '../../auth/decorators/auth.decorators';
import { TenantApiKeyGuard } from '../guards/tenant-api-key.guard';
import { CurrentTenant } from '../decorators/current-tenant.decorator';
import { UsageService } from '../services/usage.service';
import { Tenant } from '../entities/tenant.entity';
import { PLAN_LIMITS } from '../constants/plans';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Public()
@UseGuards(TenantApiKeyGuard)
@Controller('api/v1/account')
export class V1AccountController {
  constructor(
    private readonly usageService: UsageService,
    @InjectRepository(Tenant, 'tenant')
    private readonly tenantRepository: Repository<Tenant>,
  ) {}

  @Get('usage')
  async getUsage(@CurrentTenant() tenant: { tenantId: string }) {
    const tenantEntity = await this.tenantRepository.findOne({ where: { id: tenant.tenantId } });
    if (!tenantEntity) {
      throw new NotFoundException('Tenant not found');
    }

    const stats = await this.usageService.getStats(tenant.tenantId);
    const limits = PLAN_LIMITS[tenantEntity.plan];

    return {
      plan: tenantEntity.plan,
      usage: {
        messagesToday: stats.messagesToday,
        messagesThisWeek: stats.messagesThisWeek,
        messagesThisMonth: stats.messagesThisMonth,
        apiCallsToday: stats.apiCallsToday,
      },
      limits: {
        messagesPerDay: limits.messagesPerDay,
        maxSessions: limits.maxSessions,
        requestsPerMinute: limits.requestsPerMinute,
      },
      remaining: {
        messagesToday: Math.max(0, limits.messagesPerDay - stats.messagesToday),
      },
    };
  }
}
