import { Test, TestingModule } from '@nestjs/testing';
import { HttpException, HttpStatus } from '@nestjs/common';
import { RateLimiterService } from './rate-limiter.service';
import { UsageService } from './usage.service';
import { TenantPlan } from '../entities/tenant.entity';
import { PLAN_LIMITS } from '../constants/plans';

const mockUsageService = {
  getMessageCountToday: jest.fn(),
};

describe('RateLimiterService', () => {
  let service: RateLimiterService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RateLimiterService,
        { provide: UsageService, useValue: mockUsageService },
      ],
    }).compile();

    service = module.get<RateLimiterService>(RateLimiterService);
  });

  describe('checkDailyLimit', () => {
    it('should pass when usage is below the daily limit', async () => {
      mockUsageService.getMessageCountToday.mockResolvedValue(50);

      await expect(service.checkDailyLimit('tenant-1', TenantPlan.FREE)).resolves.toBeUndefined();
    });

    it('should throw 429 when daily limit is reached for FREE plan', async () => {
      mockUsageService.getMessageCountToday.mockResolvedValue(100);

      try {
        await service.checkDailyLimit('tenant-1', TenantPlan.FREE);
        fail('Expected HttpException to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      }
    });

    it('should throw 429 when daily limit is reached for BUSINESS plan', async () => {
      mockUsageService.getMessageCountToday.mockResolvedValue(10000);

      try {
        await service.checkDailyLimit('tenant-1', TenantPlan.BUSINESS);
        fail('Expected HttpException to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        const response = (error as HttpException).getResponse() as Record<string, unknown>;
        expect(response.limit).toBe(PLAN_LIMITS[TenantPlan.BUSINESS].messagesPerDay);
      }
    });

    it('should allow higher limits for SCALE plan', async () => {
      mockUsageService.getMessageCountToday.mockResolvedValue(50000);

      await expect(service.checkDailyLimit('tenant-1', TenantPlan.SCALE)).resolves.toBeUndefined();
    });
  });

  describe('checkMinuteLimit', () => {
    it('should allow first request in a new window', () => {
      expect(() => service.checkMinuteLimit('tenant-1', TenantPlan.FREE)).not.toThrow();
    });

    it('should allow requests within the per-minute limit', () => {
      for (let i = 0; i < PLAN_LIMITS[TenantPlan.FREE].requestsPerMinute; i++) {
        expect(() => service.checkMinuteLimit('tenant-1', TenantPlan.FREE)).not.toThrow();
      }
    });

    it('should throw 429 when per-minute limit is exceeded', () => {
      // Fill up the limit (first call creates the window)
      for (let i = 0; i < PLAN_LIMITS[TenantPlan.FREE].requestsPerMinute; i++) {
        service.checkMinuteLimit('tenant-2', TenantPlan.FREE);
      }

      // Next request should exceed the limit
      try {
        service.checkMinuteLimit('tenant-2', TenantPlan.FREE);
        fail('Expected HttpException to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      }
    });

    it('should track limits independently per tenant', () => {
      // Fill tenant-a to the limit
      for (let i = 0; i < PLAN_LIMITS[TenantPlan.FREE].requestsPerMinute; i++) {
        service.checkMinuteLimit('tenant-a', TenantPlan.FREE);
      }

      // tenant-b should still be allowed
      expect(() => service.checkMinuteLimit('tenant-b', TenantPlan.FREE)).not.toThrow();
    });

    it('should allow higher limits for upgraded plans', () => {
      // SCALE plan has 300 requests/minute
      for (let i = 0; i < 100; i++) {
        expect(() => service.checkMinuteLimit('tenant-scale', TenantPlan.SCALE)).not.toThrow();
      }
    });
  });
});
