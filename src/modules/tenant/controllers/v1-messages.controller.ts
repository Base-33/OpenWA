import { Controller, Post, Get, Body, Query, UseGuards, NotFoundException, HttpException, HttpStatus } from '@nestjs/common';
import { Public } from '../../auth/decorators/auth.decorators';
import { TenantApiKeyGuard } from '../guards/tenant-api-key.guard';
import { CurrentTenant } from '../decorators/current-tenant.decorator';
import { MessageService } from '../../message/message.service';
import { UsageService } from '../services/usage.service';
import { RateLimiterService } from '../services/rate-limiter.service';
import { AntiBanService } from '../services/anti-ban.service';
import { V1SendTextDto } from '../dto/send-text.dto';
import { V1SendMediaDto } from '../dto/send-media.dto';
import { V1SendLocationDto } from '../dto/send-location.dto';
import { UsageType } from '../entities/usage-record.entity';
import { Tenant, TenantPlan } from '../entities/tenant.entity';
import { TenantSession } from '../entities/tenant-session.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Public()
@UseGuards(TenantApiKeyGuard)
@Controller('api/v1/messages')
export class V1MessagesController {
  constructor(
    private readonly messageService: MessageService,
    private readonly usageService: UsageService,
    private readonly rateLimiterService: RateLimiterService,
    private readonly antiBanService: AntiBanService,
    @InjectRepository(Tenant, 'tenant')
    private readonly tenantRepository: Repository<Tenant>,
    @InjectRepository(TenantSession, 'tenant')
    private readonly tenantSessionRepository: Repository<TenantSession>,
  ) {}

  @Post('send-text')
  async sendText(
    @CurrentTenant() tenant: { tenantId: string },
    @Body() dto: V1SendTextDto,
  ) {
    const tenantEntity = await this.getTenant(tenant.tenantId);
    const session = await this.getActiveSession(tenant.tenantId);

    // Rate limiting
    this.rateLimiterService.checkMinuteLimit(tenant.tenantId, tenantEntity.plan);
    const messagesToday = await this.rateLimiterService.checkDailyLimit(tenant.tenantId, tenantEntity.plan);

    // Warm-up limit: enforce reduced daily limit for new sessions
    await this.checkWarmUpLimit(tenant.tenantId, session, tenantEntity.plan, messagesToday);

    // Anti-ban checks
    this.antiBanService.checkDuplicateMessage(dto.chatId, dto.text);
    await this.antiBanService.validateContact(dto.chatId);

    // Send via OpenWA
    const result = await this.messageService.sendText(session.openwaSessionId, {
      chatId: dto.chatId,
      text: dto.text,
    });

    // Record usage
    await this.usageService.record(tenant.tenantId, UsageType.MESSAGE_SENT, session.openwaSessionId, {
      chatId: dto.chatId,
      type: 'text',
    });

    return {
      success: true,
      messageId: result.messageId,
      timestamp: result.timestamp,
    };
  }

  @Post('send-media')
  async sendMedia(
    @CurrentTenant() tenant: { tenantId: string },
    @Body() dto: V1SendMediaDto,
  ) {
    const tenantEntity = await this.getTenant(tenant.tenantId);
    const session = await this.getActiveSession(tenant.tenantId);

    // Rate limiting
    this.rateLimiterService.checkMinuteLimit(tenant.tenantId, tenantEntity.plan);
    const messagesToday = await this.rateLimiterService.checkDailyLimit(tenant.tenantId, tenantEntity.plan);

    // Warm-up limit: enforce reduced daily limit for new sessions
    await this.checkWarmUpLimit(tenant.tenantId, session, tenantEntity.plan, messagesToday);

    // Anti-ban checks
    await this.antiBanService.validateContact(dto.chatId);

    // Build the media DTO for OpenWA
    const mediaDto = {
      chatId: dto.chatId,
      url: dto.mediaUrl,
      mimetype: this.getMimetype(dto.mediaType),
      caption: dto.caption,
      filename: dto.filename,
    };

    // Send via OpenWA based on media type
    let result;
    switch (dto.mediaType) {
      case 'image':
        result = await this.messageService.sendImage(session.openwaSessionId, mediaDto);
        break;
      case 'video':
        result = await this.messageService.sendVideo(session.openwaSessionId, mediaDto);
        break;
      case 'audio':
        result = await this.messageService.sendAudio(session.openwaSessionId, mediaDto);
        break;
      case 'document':
        result = await this.messageService.sendDocument(session.openwaSessionId, mediaDto);
        break;
      case 'sticker':
        result = await this.messageService.sendSticker(session.openwaSessionId, mediaDto);
        break;
      default:
        result = await this.messageService.sendImage(session.openwaSessionId, mediaDto);
    }

    // Record usage
    await this.usageService.record(tenant.tenantId, UsageType.MESSAGE_SENT, session.openwaSessionId, {
      chatId: dto.chatId,
      type: dto.mediaType,
    });

    return {
      success: true,
      messageId: result.messageId,
      timestamp: result.timestamp,
    };
  }

  @Post('send-location')
  async sendLocation(
    @CurrentTenant() tenant: { tenantId: string },
    @Body() dto: V1SendLocationDto,
  ) {
    const tenantEntity = await this.getTenant(tenant.tenantId);
    const session = await this.getActiveSession(tenant.tenantId);

    // Rate limiting
    this.rateLimiterService.checkMinuteLimit(tenant.tenantId, tenantEntity.plan);
    const messagesToday = await this.rateLimiterService.checkDailyLimit(tenant.tenantId, tenantEntity.plan);

    // Warm-up limit: enforce reduced daily limit for new sessions
    await this.checkWarmUpLimit(tenant.tenantId, session, tenantEntity.plan, messagesToday);

    // Anti-ban checks
    await this.antiBanService.validateContact(dto.chatId);

    // Send via OpenWA
    const result = await this.messageService.sendLocation(session.openwaSessionId, {
      chatId: dto.chatId,
      latitude: dto.latitude,
      longitude: dto.longitude,
      description: dto.description,
    });

    // Record usage
    await this.usageService.record(tenant.tenantId, UsageType.MESSAGE_SENT, session.openwaSessionId, {
      chatId: dto.chatId,
      type: 'location',
    });

    return {
      success: true,
      messageId: result.messageId,
      timestamp: result.timestamp,
    };
  }

  @Get()
  async getMessages(
    @CurrentTenant() tenant: { tenantId: string },
    @Query('chatId') chatId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const session = await this.getActiveSession(tenant.tenantId);

    // Record API call usage
    await this.usageService.record(tenant.tenantId, UsageType.API_CALL, session.openwaSessionId, {
      endpoint: 'GET /api/v1/messages',
    });

    const result = await this.messageService.getMessages(session.openwaSessionId, {
      chatId,
      limit: limit ? parseInt(limit, 10) : undefined,
      offset: offset ? parseInt(offset, 10) : undefined,
    });

    return {
      messages: result.messages,
      total: result.total,
    };
  }

  private async getTenant(tenantId: string): Promise<Tenant> {
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }
    return tenant;
  }

  private async getActiveSession(tenantId: string): Promise<TenantSession> {
    const session = await this.tenantSessionRepository.findOne({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
    if (!session) {
      throw new NotFoundException('No active session found. Please connect a session first via POST /api/v1/sessions/connect');
    }
    return session;
  }

  private getMimetype(mediaType: string): string {
    const mimetypes: Record<string, string> = {
      image: 'image/jpeg',
      video: 'video/mp4',
      audio: 'audio/mpeg',
      document: 'application/octet-stream',
      sticker: 'image/webp',
    };
    return mimetypes[mediaType] || 'application/octet-stream';
  }

  /**
   * Enforce warm-up limit for new sessions. During the warm-up period,
   * sessions have a reduced daily message limit that increases linearly.
   * Accepts the already-fetched messagesToday count to avoid a redundant DB query.
   */
  private async checkWarmUpLimit(tenantId: string, session: TenantSession, plan: TenantPlan, messagesToday: number): Promise<void> {
    const warmUpLimit = this.antiBanService.getWarmUpLimit(session.createdAt, plan);

    if (messagesToday >= warmUpLimit) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Warm-up limit reached. New sessions have a gradual message limit that increases over time. Current limit: ${warmUpLimit} messages/day.`,
          limit: warmUpLimit,
          used: messagesToday,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
