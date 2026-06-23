import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConflictException, UnauthorizedException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { TenantService } from './tenant.service';
import { Tenant, TenantPlan, TenantStatus } from './entities/tenant.entity';
import { TenantApiKey } from './entities/tenant-api-key.entity';

jest.mock('bcrypt');

const mockTenantRepository = {
  findOne: jest.fn(),
  find: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};

const mockApiKeyRepository = {
  findOne: jest.fn(),
  find: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  remove: jest.fn(),
};

const mockJwtService = {
  sign: jest.fn().mockReturnValue('mock-jwt-token'),
};

describe('TenantService', () => {
  let service: TenantService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantService,
        { provide: getRepositoryToken(Tenant, 'tenant'), useValue: mockTenantRepository },
        { provide: getRepositoryToken(TenantApiKey, 'tenant'), useValue: mockApiKeyRepository },
        { provide: JwtService, useValue: mockJwtService },
      ],
    }).compile();

    service = module.get<TenantService>(TenantService);
  });

  describe('register', () => {
    const dto = { name: 'Test User', email: 'test@example.com', password: 'securepass123' };

    it('should hash the password and create a tenant', async () => {
      mockTenantRepository.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');
      const tenantEntity = {
        id: 'tenant-id-1',
        name: dto.name,
        email: dto.email,
        passwordHash: 'hashed-password',
        plan: TenantPlan.FREE,
        status: TenantStatus.ACTIVE,
      };
      mockTenantRepository.create.mockReturnValue(tenantEntity);
      mockTenantRepository.save.mockResolvedValue(tenantEntity);

      const result = await service.register(dto);

      expect(bcrypt.hash).toHaveBeenCalledWith(dto.password, 12);
      expect(mockTenantRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: dto.name,
          email: dto.email,
          passwordHash: 'hashed-password',
        }),
      );
      expect(mockTenantRepository.save).toHaveBeenCalled();
      expect(result.tenant).toEqual(tenantEntity);
      expect(result.accessToken).toBe('mock-jwt-token');
    });

    it('should reject registration if email already exists', async () => {
      mockTenantRepository.findOne.mockResolvedValue({ id: 'existing-id', email: dto.email });

      await expect(service.register(dto)).rejects.toThrow(ConflictException);
    });

    it('should generate a JWT with tenant id and email', async () => {
      mockTenantRepository.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');
      const saved = { id: 'tenant-id-2', email: dto.email, name: dto.name };
      mockTenantRepository.create.mockReturnValue(saved);
      mockTenantRepository.save.mockResolvedValue(saved);

      await service.register(dto);

      expect(mockJwtService.sign).toHaveBeenCalledWith({ sub: 'tenant-id-2', email: dto.email });
    });
  });

  describe('login', () => {
    const dto = { email: 'test@example.com', password: 'securepass123' };
    const tenant = {
      id: 'tenant-id-1',
      email: dto.email,
      passwordHash: '$2b$12$hashedvalue',
      plan: TenantPlan.FREE,
    };

    it('should return tenant and token for valid credentials', async () => {
      mockTenantRepository.findOne.mockResolvedValue(tenant);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.login(dto);

      expect(bcrypt.compare).toHaveBeenCalledWith(dto.password, tenant.passwordHash);
      expect(result.tenant).toEqual(tenant);
      expect(result.accessToken).toBe('mock-jwt-token');
    });

    it('should throw UnauthorizedException for non-existent email', async () => {
      mockTenantRepository.findOne.mockResolvedValue(null);

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for wrong password', async () => {
      mockTenantRepository.findOne.mockResolvedValue(tenant);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('createApiKey', () => {
    it('should create an API key with tuma_ prefix', async () => {
      const tenant = { id: 'tenant-id-1', plan: TenantPlan.STARTUP };
      mockTenantRepository.findOne.mockResolvedValue(tenant);
      const savedKey = { id: 'key-id-1', tenantId: 'tenant-id-1', name: 'My Key', rateLimit: 1000 };
      mockApiKeyRepository.create.mockReturnValue(savedKey);
      mockApiKeyRepository.save.mockResolvedValue(savedKey);

      const result = await service.createApiKey('tenant-id-1', { name: 'My Key' });

      expect(result.rawKey).toMatch(/^tuma_k1_/);
      expect(result.apiKey).toEqual(savedKey);
    });

    it('should throw NotFoundException for non-existent tenant', async () => {
      mockTenantRepository.findOne.mockResolvedValue(null);

      await expect(service.createApiKey('non-existent', { name: 'Key' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('validateTenantApiKey', () => {
    it('should return the API key and update usage stats', async () => {
      const apiKey = {
        id: 'key-id-1',
        tenantId: 'tenant-id-1',
        keyHash: 'some-hash',
        isActive: true,
        lastUsedAt: null,
        usageCount: 5,
      };
      mockApiKeyRepository.findOne.mockResolvedValue(apiKey);
      mockApiKeyRepository.save.mockResolvedValue(apiKey);

      const result = await service.validateTenantApiKey('tuma_k1_abc123');

      expect(result.usageCount).toBe(6);
      expect(result.lastUsedAt).toBeInstanceOf(Date);
      expect(mockApiKeyRepository.save).toHaveBeenCalled();
    });

    it('should throw UnauthorizedException for invalid key', async () => {
      mockApiKeyRepository.findOne.mockResolvedValue(null);

      await expect(service.validateTenantApiKey('tuma_k1_invalid')).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for inactive key', async () => {
      mockApiKeyRepository.findOne.mockResolvedValue({
        id: 'key-id-1',
        isActive: false,
      });

      await expect(service.validateTenantApiKey('tuma_k1_revoked')).rejects.toThrow(UnauthorizedException);
    });
  });
});
