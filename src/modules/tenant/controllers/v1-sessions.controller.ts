import { Controller, Post, Get, Body, UseGuards, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { Public } from '../../auth/decorators/auth.decorators';
import { TenantApiKeyGuard } from '../guards/tenant-api-key.guard';
import { CurrentTenant } from '../decorators/current-tenant.decorator';
import { SessionService } from '../../session/session.service';
import { V1ConnectSessionDto } from '../dto/connect-session.dto';
import { UsageService } from '../services/usage.service';
import { UsageType } from '../entities/usage-record.entity';
import { Tenant, TenantPlan } from '../entities/tenant.entity';
import { TenantSession } from '../entities/tenant-session.entity';
import { PLAN_LIMITS } from '../constants/plans';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Public()
@UseGuards(TenantApiKeyGuard)
@Controller('api/v1/sessions')
export class V1SessionsController {
  constructor(
    private readonly sessionService: SessionService,
    private readonly usageService: UsageService,
    @InjectRepository(Tenant, 'tenant')
    private readonly tenantRepository: Repository<Tenant>,
    @InjectRepository(TenantSession, 'tenant')
    private readonly tenantSessionRepository: Repository<TenantSession>,
  ) {}

  @Post('connect')
  async connect(
    @CurrentTenant() tenant: { tenantId: string },
    @Body() dto: V1ConnectSessionDto,
  ) {
    const tenantEntity = await this.getTenant(tenant.tenantId);

    // Check session limit based on plan
    const existingSessionCount = await this.tenantSessionRepository.count({
      where: { tenantId: tenant.tenantId },
    });

    const limits = PLAN_LIMITS[tenantEntity.plan];
    if (existingSessionCount >= limits.maxSessions) {
      throw new HttpException(
        {
          statusCode: HttpStatus.FORBIDDEN,
          message: `Session limit reached (${limits.maxSessions} sessions for ${tenantEntity.plan} plan)`,
          limit: limits.maxSessions,
          current: existingSessionCount,
        },
        HttpStatus.FORBIDDEN,
      );
    }

    // Create an OpenWA session
    const sessionName = `tuma_${tenant.tenantId.substring(0, 8)}_${dto.name}`;
    const openwaSession = await this.sessionService.create({ name: sessionName });

    // Start the session
    await this.sessionService.start(openwaSession.id);

    // Link it to the tenant
    const tenantSession = this.tenantSessionRepository.create({
      tenantId: tenant.tenantId,
      openwaSessionId: openwaSession.id,
      name: dto.name,
      status: 'initializing',
    });
    await this.tenantSessionRepository.save(tenantSession);

    // Record usage
    await this.usageService.record(tenant.tenantId, UsageType.API_CALL, openwaSession.id, {
      endpoint: 'POST /api/v1/sessions/connect',
    });

    return {
      success: true,
      session: {
        id: tenantSession.id,
        name: tenantSession.name,
        status: tenantSession.status,
        createdAt: tenantSession.createdAt,
      },
    };
  }

  @Get('qr')
  async getQr(@CurrentTenant() tenant: { tenantId: string }) {
    const session = await this.getActiveSession(tenant.tenantId);

    try {
      const qrData = await this.sessionService.getQRCode(session.openwaSessionId);
      return {
        sessionId: session.id,
        status: qrData.status,
        qrCode: qrData.qrCode,
      };
    } catch {
      const openwaSession = await this.sessionService.findOne(session.openwaSessionId);
      return {
        sessionId: session.id,
        status: openwaSession.status,
        qrCode: null,
      };
    }
  }

  @Get('status')
  async getStatus(@CurrentTenant() tenant: { tenantId: string }) {
    const sessions = await this.tenantSessionRepository.find({
      where: { tenantId: tenant.tenantId },
      order: { createdAt: 'DESC' },
    });

    const sessionsWithStatus = await Promise.all(
      sessions.map(async (ts) => {
        try {
          const openwaSession = await this.sessionService.findOne(ts.openwaSessionId);
          return {
            id: ts.id,
            name: ts.name,
            status: openwaSession.status,
            phone: openwaSession.phone || ts.phone,
            createdAt: ts.createdAt,
          };
        } catch {
          return {
            id: ts.id,
            name: ts.name,
            status: ts.status,
            phone: ts.phone,
            createdAt: ts.createdAt,
          };
        }
      }),
    );

    return { sessions: sessionsWithStatus };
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
      throw new NotFoundException('No session found. Please connect a session first via POST /api/v1/sessions/connect');
    }
    return session;
  }
}
