import { Controller, Post, Get, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { Public } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { CurrentTenant } from './decorators/current-tenant.decorator';
import { TenantService } from './tenant.service';
import { CreateTenantApiKeyDto } from './dto';

@Controller('api/tenant/api-keys')
@Public() // Bypass OpenWA's global ApiKeyGuard - tenant endpoints use their own JWT guard
@UseGuards(JwtAuthGuard)
export class TenantApiKeysController {
  constructor(private readonly tenantService: TenantService) {}

  @Post()
  async create(
    @CurrentTenant() tenant: { tenantId: string },
    @Body() dto: CreateTenantApiKeyDto,
  ) {
    const { apiKey, rawKey } = await this.tenantService.createApiKey(tenant.tenantId, dto);
    return {
      id: apiKey.id,
      name: apiKey.name,
      keyPrefix: apiKey.keyPrefix,
      rateLimit: apiKey.rateLimit,
      createdAt: apiKey.createdAt,
      key: rawKey, // Only returned on creation
    };
  }

  @Get()
  async list(@CurrentTenant() tenant: { tenantId: string }) {
    const keys = await this.tenantService.listApiKeys(tenant.tenantId);
    return keys.map((k) => ({
      id: k.id,
      name: k.name,
      keyPrefix: k.keyPrefix,
      isActive: k.isActive,
      rateLimit: k.rateLimit,
      createdAt: k.createdAt,
      lastUsedAt: k.lastUsedAt,
      usageCount: k.usageCount,
    }));
  }

  @Delete(':id')
  async delete(
    @CurrentTenant() tenant: { tenantId: string },
    @Param('id') id: string,
  ) {
    await this.tenantService.deleteApiKey(tenant.tenantId, id);
    return { deleted: true };
  }
}
