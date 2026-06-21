import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { TenantService } from '../tenant.service';

@Injectable()
export class TenantApiKeyGuard implements CanActivate {
  constructor(private readonly tenantService: TenantService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const apiKeyHeader = request.headers['x-api-key'] as string | undefined;

    if (!apiKeyHeader) {
      throw new UnauthorizedException('API key is required');
    }

    if (!apiKeyHeader.startsWith('tuma_')) {
      throw new UnauthorizedException('Invalid tenant API key format');
    }

    const tenantApiKey = await this.tenantService.validateTenantApiKey(apiKeyHeader);

    // Attach tenant info to request
    (request as Request & { tenant: { tenantId: string } }).tenant = {
      tenantId: tenantApiKey.tenantId,
    };

    return true;
  }
}
