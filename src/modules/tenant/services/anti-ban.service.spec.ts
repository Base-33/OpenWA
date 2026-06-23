import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AntiBanService } from './anti-ban.service';
import { TenantSession } from '../entities/tenant-session.entity';
import { TenantPlan } from '../entities/tenant.entity';
import { PLAN_LIMITS } from '../constants/plans';

const mockTenantSessionRepository = {
  findOne: jest.fn(),
  find: jest.fn(),
};

describe('AntiBanService', () => {
  let service: AntiBanService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AntiBanService,
        { provide: getRepositoryToken(TenantSession, 'tenant'), useValue: mockTenantSessionRepository },
      ],
    }).compile();

    service = module.get<AntiBanService>(AntiBanService);
  });

  describe('getWarmUpLimit', () => {
    it('should return full daily limit after warm-up period is over', () => {
      const createdAt = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000); // 8 days ago

      const limit = service.getWarmUpLimit(createdAt, TenantPlan.FREE);

      expect(limit).toBe(PLAN_LIMITS[TenantPlan.FREE].messagesPerDay);
    });

    it('should return reduced limit on day 0 (10% of daily limit)', () => {
      const createdAt = new Date(); // just created

      const limit = service.getWarmUpLimit(createdAt, TenantPlan.FREE);

      // 10% of 100 = 10
      expect(limit).toBe(Math.floor(PLAN_LIMITS[TenantPlan.FREE].messagesPerDay * 0.1));
    });

    it('should gradually increase the limit over the warm-up period', () => {
      const limits: number[] = [];
      for (let day = 0; day <= 7; day++) {
        const createdAt = new Date(Date.now() - day * 24 * 60 * 60 * 1000);
        limits.push(service.getWarmUpLimit(createdAt, TenantPlan.STARTUP));
      }

      // Each day should have an equal or higher limit than the previous
      for (let i = 1; i < limits.length; i++) {
        expect(limits[i]).toBeGreaterThanOrEqual(limits[i - 1]);
      }
    });

    it('should apply plan-specific daily limits during warm-up', () => {
      const createdAt = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000); // well past warm-up

      const freeLimit = service.getWarmUpLimit(createdAt, TenantPlan.FREE);
      const businessLimit = service.getWarmUpLimit(createdAt, TenantPlan.BUSINESS);

      expect(businessLimit).toBeGreaterThan(freeLimit);
      expect(freeLimit).toBe(PLAN_LIMITS[TenantPlan.FREE].messagesPerDay);
      expect(businessLimit).toBe(PLAN_LIMITS[TenantPlan.BUSINESS].messagesPerDay);
    });
  });

  describe('checkDuplicateMessage', () => {
    it('should allow a message when no duplicate exists', () => {
      expect(() => service.checkDuplicateMessage('123@c.us', 'Hello!')).not.toThrow();
    });

    it('should reject duplicate message to same recipient within 60 seconds', () => {
      service.checkDuplicateMessage('123@c.us', 'Hello!');

      expect(() => service.checkDuplicateMessage('123@c.us', 'Hello!')).toThrow(BadRequestException);
    });

    it('should allow same body to different recipients', () => {
      service.checkDuplicateMessage('123@c.us', 'Hello!');

      expect(() => service.checkDuplicateMessage('456@c.us', 'Hello!')).not.toThrow();
    });

    it('should allow different body to same recipient', () => {
      service.checkDuplicateMessage('123@c.us', 'Hello!');

      expect(() => service.checkDuplicateMessage('123@c.us', 'Hi there!')).not.toThrow();
    });

    it('should allow same message after the dedup window expires', () => {
      jest.useFakeTimers();
      try {
        service.checkDuplicateMessage('123@c.us', 'Hello!');

        // Advance time past the 60s dedup window
        jest.advanceTimersByTime(61_000);

        expect(() => service.checkDuplicateMessage('123@c.us', 'Hello!')).not.toThrow();
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('validateContact', () => {
    it('should accept valid phone@c.us format', async () => {
      const result = await service.validateContact('2547123456789@c.us');
      expect(result).toBe(true);
    });

    it('should accept valid phone@s.whatsapp.net format', async () => {
      const result = await service.validateContact('2547123456789@s.whatsapp.net');
      expect(result).toBe(true);
    });

    it('should accept group chat IDs without validation', async () => {
      const result = await service.validateContact('120363123456789@g.us');
      expect(result).toBe(true);
    });

    it('should reject invalid chat ID format', async () => {
      await expect(service.validateContact('invalid-format')).rejects.toThrow(BadRequestException);
    });

    it('should reject chat ID with too few digits', async () => {
      await expect(service.validateContact('123@c.us')).rejects.toThrow(BadRequestException);
    });
  });
});
