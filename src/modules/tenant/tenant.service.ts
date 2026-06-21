import { Injectable, ConflictException, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'crypto';
import * as bcrypt from 'bcrypt';
import { Tenant, TenantPlan } from './entities/tenant.entity';
import { TenantApiKey } from './entities/tenant-api-key.entity';
import { RegisterDto, LoginDto, CreateTenantApiKeyDto } from './dto';
import { hashApiKey } from '../auth/api-key-hash';
import { createLogger } from '../../common/services/logger.service';

const BCRYPT_ROUNDS = 12;

/** Rate limits by plan (messages per hour) */
const PLAN_RATE_LIMITS: Record<TenantPlan, number> = {
  [TenantPlan.FREE]: 100,
  [TenantPlan.STARTUP]: 1000,
  [TenantPlan.BUSINESS]: 5000,
  [TenantPlan.SCALE]: 50000,
};

@Injectable()
export class TenantService {
  private readonly logger = createLogger('TenantService');

  constructor(
    @InjectRepository(Tenant, 'tenant')
    private readonly tenantRepository: Repository<Tenant>,
    @InjectRepository(TenantApiKey, 'tenant')
    private readonly tenantApiKeyRepository: Repository<TenantApiKey>,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<{ tenant: Tenant; accessToken: string }> {
    // Check if email already exists
    const existing = await this.tenantRepository.findOne({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const tenant = this.tenantRepository.create({
      name: dto.name,
      email: dto.email,
      passwordHash,
      company: dto.company || null,
    });

    const saved = await this.tenantRepository.save(tenant);
    this.logger.log(`Tenant registered: ${saved.email}`, { tenantId: saved.id, action: 'tenant_registered' });

    const accessToken = this.generateToken(saved);

    return { tenant: saved, accessToken };
  }

  async login(dto: LoginDto): Promise<{ tenant: Tenant; accessToken: string }> {
    const tenant = await this.tenantRepository.findOne({ where: { email: dto.email } });
    if (!tenant) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await bcrypt.compare(dto.password, tenant.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const accessToken = this.generateToken(tenant);
    this.logger.log(`Tenant logged in: ${tenant.email}`, { tenantId: tenant.id, action: 'tenant_login' });

    return { tenant, accessToken };
  }

  async createApiKey(tenantId: string, dto: CreateTenantApiKeyDto): Promise<{ apiKey: TenantApiKey; rawKey: string }> {
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    // Generate secure random key: tuma_k1_<32 bytes hex>
    const rawKey = `tuma_k1_${randomBytes(32).toString('hex')}`;
    const keyHash = hashApiKey(rawKey, process.env.API_KEY_PEPPER);
    const keyPrefix = rawKey.substring(0, 12);

    const rateLimit = PLAN_RATE_LIMITS[tenant.plan];

    const apiKey = this.tenantApiKeyRepository.create({
      tenantId,
      name: dto.name,
      keyHash,
      keyPrefix,
      rateLimit,
    });

    const saved = await this.tenantApiKeyRepository.save(apiKey);
    this.logger.log(`Tenant API key created: ${saved.name}`, {
      tenantId,
      keyId: saved.id,
      action: 'tenant_api_key_created',
    });

    return { apiKey: saved, rawKey };
  }

  async listApiKeys(tenantId: string): Promise<TenantApiKey[]> {
    return this.tenantApiKeyRepository.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async deleteApiKey(tenantId: string, keyId: string): Promise<void> {
    const apiKey = await this.tenantApiKeyRepository.findOne({
      where: { id: keyId, tenantId },
    });

    if (!apiKey) {
      throw new NotFoundException('API key not found');
    }

    await this.tenantApiKeyRepository.remove(apiKey);
    this.logger.log(`Tenant API key deleted: ${apiKey.name}`, {
      tenantId,
      keyId,
      action: 'tenant_api_key_deleted',
    });
  }

  async validateTenantApiKey(rawKey: string): Promise<TenantApiKey> {
    const keyHash = hashApiKey(rawKey, process.env.API_KEY_PEPPER);
    const apiKey = await this.tenantApiKeyRepository.findOne({ where: { keyHash } });

    if (!apiKey) {
      throw new UnauthorizedException('Invalid tenant API key');
    }

    if (!apiKey.isActive) {
      throw new UnauthorizedException('Tenant API key is revoked');
    }

    // Update usage stats
    apiKey.lastUsedAt = new Date();
    apiKey.usageCount += 1;
    await this.tenantApiKeyRepository.save(apiKey);

    return apiKey;
  }

  private generateToken(tenant: Tenant): string {
    const payload = { sub: tenant.id, email: tenant.email };
    return this.jwtService.sign(payload);
  }
}
