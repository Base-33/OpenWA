import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TenantApiKeyGuard } from './tenant-api-key.guard';
import { TenantService } from '../tenant.service';

const mockTenantService = {
  validateTenantApiKey: jest.fn(),
};

function createMockContext(headers: Record<string, string> = {}): ExecutionContext {
  const request = { headers, tenant: undefined };
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('TenantApiKeyGuard', () => {
  let guard: TenantApiKeyGuard;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantApiKeyGuard,
        { provide: TenantService, useValue: mockTenantService },
      ],
    }).compile();

    guard = module.get<TenantApiKeyGuard>(TenantApiKeyGuard);
  });

  it('should throw UnauthorizedException when x-api-key header is missing', async () => {
    const context = createMockContext({});

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(context)).rejects.toThrow('API key is required');
  });

  it('should throw UnauthorizedException when key does not start with tuma_', async () => {
    const context = createMockContext({ 'x-api-key': 'invalid_key_format' });

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(context)).rejects.toThrow('Invalid tenant API key format');
  });

  it('should validate the key and attach tenant info to request on success', async () => {
    const apiKeyResult = { tenantId: 'tenant-123', id: 'key-1', isActive: true };
    mockTenantService.validateTenantApiKey.mockResolvedValue(apiKeyResult);

    const context = createMockContext({ 'x-api-key': 'tuma_k1_abc123def456' });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(mockTenantService.validateTenantApiKey).toHaveBeenCalledWith('tuma_k1_abc123def456');

    // Verify tenant info was attached to request
    const request = context.switchToHttp().getRequest() as { tenant: { tenantId: string } };
    expect(request.tenant.tenantId).toBe('tenant-123');
  });

  it('should propagate UnauthorizedException from validateTenantApiKey for invalid key', async () => {
    mockTenantService.validateTenantApiKey.mockRejectedValue(
      new UnauthorizedException('Invalid tenant API key'),
    );

    const context = createMockContext({ 'x-api-key': 'tuma_k1_invalid_key_here' });

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(context)).rejects.toThrow('Invalid tenant API key');
  });

  it('should propagate UnauthorizedException from validateTenantApiKey for inactive key', async () => {
    mockTenantService.validateTenantApiKey.mockRejectedValue(
      new UnauthorizedException('Tenant API key is revoked'),
    );

    const context = createMockContext({ 'x-api-key': 'tuma_k1_revoked_key_here' });

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(context)).rejects.toThrow('Tenant API key is revoked');
  });
});
