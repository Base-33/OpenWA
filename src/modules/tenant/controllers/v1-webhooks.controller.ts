import { Controller, Post, Get, Delete, Body, Param, UseGuards, NotFoundException } from '@nestjs/common';
import { Public } from '../../auth/decorators/auth.decorators';
import { TenantApiKeyGuard } from '../guards/tenant-api-key.guard';
import { CurrentTenant } from '../decorators/current-tenant.decorator';
import { WebhookService } from '../../webhook/webhook.service';
import { V1RegisterWebhookDto } from '../dto/register-webhook.dto';
import { UsageService } from '../services/usage.service';
import { UsageType } from '../entities/usage-record.entity';
import { TenantSession } from '../entities/tenant-session.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Public()
@UseGuards(TenantApiKeyGuard)
@Controller('api/v1/webhooks')
export class V1WebhooksController {
  constructor(
    private readonly webhookService: WebhookService,
    private readonly usageService: UsageService,
    @InjectRepository(TenantSession, 'tenant')
    private readonly tenantSessionRepository: Repository<TenantSession>,
  ) {}

  @Post()
  async register(
    @CurrentTenant() tenant: { tenantId: string },
    @Body() dto: V1RegisterWebhookDto,
  ) {
    const session = await this.getActiveSession(tenant.tenantId);

    const webhook = await this.webhookService.create(session.openwaSessionId, {
      url: dto.url,
      events: dto.events || ['message.received'],
      secret: dto.secret,
    });

    // Record usage
    await this.usageService.record(tenant.tenantId, UsageType.API_CALL, session.openwaSessionId, {
      endpoint: 'POST /api/v1/webhooks',
    });

    return {
      success: true,
      webhook: {
        id: webhook.id,
        url: webhook.url,
        events: webhook.events,
        active: webhook.active,
        createdAt: webhook.createdAt,
      },
    };
  }

  @Get()
  async list(@CurrentTenant() tenant: { tenantId: string }) {
    const session = await this.getActiveSession(tenant.tenantId);

    const webhooks = await this.webhookService.findBySession(session.openwaSessionId);

    // Record usage
    await this.usageService.record(tenant.tenantId, UsageType.API_CALL, session.openwaSessionId, {
      endpoint: 'GET /api/v1/webhooks',
    });

    return {
      webhooks: webhooks.map((w) => ({
        id: w.id,
        url: w.url,
        events: w.events,
        active: w.active,
        createdAt: w.createdAt,
      })),
    };
  }

  @Delete(':id')
  async remove(
    @CurrentTenant() tenant: { tenantId: string },
    @Param('id') webhookId: string,
  ) {
    // Verify the webhook belongs to one of the tenant's sessions
    const sessions = await this.tenantSessionRepository.find({
      where: { tenantId: tenant.tenantId },
    });
    if (!sessions.length) {
      throw new NotFoundException('No session found. Please connect a session first via POST /api/v1/sessions/connect');
    }

    // Try to find and delete the webhook across any of the tenant's sessions
    let deleted = false;
    for (const session of sessions) {
      try {
        await this.webhookService.delete(session.openwaSessionId, webhookId);
        deleted = true;

        // Record usage
        await this.usageService.record(tenant.tenantId, UsageType.API_CALL, session.openwaSessionId, {
          endpoint: 'DELETE /api/v1/webhooks/:id',
        });
        break;
      } catch {
        // Webhook not found on this session, try next
      }
    }

    if (!deleted) {
      throw new NotFoundException(`Webhook with id '${webhookId}' not found`);
    }

    return { success: true };
  }

  private async getActiveSession(tenantId: string): Promise<TenantSession> {
    const session = await this.tenantSessionRepository.findOne({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
    if (!session) {
      throw new NotFoundException('No session found. Please connect a session first via POST /api/v1/sessions/connect');
    }
    return session;
  }
}
