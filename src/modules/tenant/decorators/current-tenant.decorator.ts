import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';

/**
 * Extract the authenticated tenant from the request.
 * Works with both JWT auth (req.user) and tenant API key auth (req.tenant).
 * Throws UnauthorizedException if no valid tenant context is found.
 * @example @CurrentTenant() tenant: { tenantId: string; email?: string }
 */
export const CurrentTenant = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): { tenantId: string; email?: string } => {
    const request = ctx.switchToHttp().getRequest<Request & { user?: { tenantId: string; email?: string }; tenant?: { tenantId: string } }>();

    // JWT-based auth attaches to req.user
    if (request.user?.tenantId) {
      return request.user;
    }

    // API key-based auth attaches to req.tenant
    if (request.tenant?.tenantId) {
      return request.tenant;
    }

    throw new UnauthorizedException('No authenticated tenant context found');
  },
);
