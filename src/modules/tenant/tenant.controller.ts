import { Controller, Get, UseGuards } from '@nestjs/common';
import { Public } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { CurrentTenant } from './decorators/current-tenant.decorator';

@Controller('api/tenant')
@Public() // Bypass OpenWA's global ApiKeyGuard
@UseGuards(JwtAuthGuard)
export class TenantController {
  @Get('profile')
  getProfile(@CurrentTenant() tenant: { tenantId: string; email?: string }) {
    return { tenantId: tenant.tenantId, email: tenant.email };
  }
}
