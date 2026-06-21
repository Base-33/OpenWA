import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { BillingService } from './billing.service';
import { Subscription, SubscriptionStatus } from '../entities/subscription.entity';
import { Payment, PaymentStatus } from '../entities/payment.entity';
import { Tenant, TenantPlan } from '../entities/tenant.entity';
import { IntasendClient } from './intasend.client';

const mockSubscriptionRepository = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};

const mockPaymentRepository = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
};

const mockTenantRepository = {
  findOne: jest.fn(),
  save: jest.fn(),
};

const mockIntasendClient = {
  initiateStkPush: jest.fn(),
};

describe('BillingService', () => {
  let service: BillingService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BillingService,
        { provide: getRepositoryToken(Subscription, 'tenant'), useValue: mockSubscriptionRepository },
        { provide: getRepositoryToken(Payment, 'tenant'), useValue: mockPaymentRepository },
        { provide: getRepositoryToken(Tenant, 'tenant'), useValue: mockTenantRepository },
        { provide: IntasendClient, useValue: mockIntasendClient },
      ],
    }).compile();

    service = module.get<BillingService>(BillingService);
  });

  describe('createSubscription', () => {
    it('should create a FREE subscription and activate it immediately', async () => {
      const tenant = { id: 'tenant-1', plan: TenantPlan.FREE };
      mockTenantRepository.findOne.mockResolvedValue(tenant);
      mockSubscriptionRepository.findOne.mockResolvedValue(null);
      const subscription = {
        id: 'sub-1',
        tenantId: 'tenant-1',
        plan: TenantPlan.FREE,
        status: SubscriptionStatus.ACTIVE,
      };
      mockSubscriptionRepository.create.mockReturnValue(subscription);
      mockSubscriptionRepository.save.mockResolvedValue(subscription);
      mockTenantRepository.save.mockResolvedValue(tenant);

      const result = await service.createSubscription('tenant-1', TenantPlan.FREE);

      expect(result.status).toBe(SubscriptionStatus.ACTIVE);
      expect(mockTenantRepository.save).toHaveBeenCalledWith(expect.objectContaining({ plan: TenantPlan.FREE }));
    });

    it('should create a paid subscription in TRIALING status', async () => {
      const tenant = { id: 'tenant-1', plan: TenantPlan.FREE };
      mockTenantRepository.findOne.mockResolvedValue(tenant);
      mockSubscriptionRepository.findOne.mockResolvedValue(null);
      const subscription = {
        id: 'sub-2',
        tenantId: 'tenant-1',
        plan: TenantPlan.STARTUP,
        status: SubscriptionStatus.TRIALING,
      };
      mockSubscriptionRepository.create.mockReturnValue(subscription);
      mockSubscriptionRepository.save.mockResolvedValue(subscription);

      const result = await service.createSubscription('tenant-1', TenantPlan.STARTUP);

      expect(result.status).toBe(SubscriptionStatus.TRIALING);
      // Should NOT update tenant plan for paid plans until payment
      expect(mockTenantRepository.save).not.toHaveBeenCalled();
    });

    it('should reject if tenant already has an active subscription', async () => {
      mockTenantRepository.findOne.mockResolvedValue({ id: 'tenant-1' });
      mockSubscriptionRepository.findOne.mockResolvedValue({ id: 'sub-existing', status: SubscriptionStatus.ACTIVE });

      await expect(service.createSubscription('tenant-1', TenantPlan.BUSINESS)).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if tenant does not exist', async () => {
      mockTenantRepository.findOne.mockResolvedValue(null);

      await expect(service.createSubscription('non-existent', TenantPlan.FREE)).rejects.toThrow(NotFoundException);
    });
  });

  describe('handlePaymentCallback', () => {
    it('should mark payment as completed and activate subscription on COMPLETE', async () => {
      const payment = {
        id: 'pay-1',
        tenantId: 'tenant-1',
        subscriptionId: 'sub-1',
        status: PaymentStatus.PENDING,
        providerRef: 'inv-123',
        mpesaRef: null,
        metadata: {},
      };
      mockPaymentRepository.findOne.mockResolvedValue(payment);
      mockPaymentRepository.save.mockResolvedValue(payment);

      const subscription = {
        id: 'sub-1',
        tenantId: 'tenant-1',
        plan: TenantPlan.STARTUP,
        status: SubscriptionStatus.TRIALING,
        messagesUsed: 5,
      };
      mockSubscriptionRepository.findOne.mockResolvedValue(subscription);
      mockSubscriptionRepository.save.mockResolvedValue(subscription);

      const tenant = { id: 'tenant-1', plan: TenantPlan.FREE };
      mockTenantRepository.findOne.mockResolvedValue(tenant);
      mockTenantRepository.save.mockResolvedValue(tenant);

      await service.handlePaymentCallback({
        invoice_id: 'inv-123',
        state: 'COMPLETE',
        mpesa_reference: 'MPESA123',
      });

      expect(payment.status).toBe(PaymentStatus.COMPLETED);
      expect(payment.mpesaRef).toBe('MPESA123');
      expect(subscription.status).toBe(SubscriptionStatus.ACTIVE);
      expect(subscription.messagesUsed).toBe(0);
    });

    it('should mark payment as failed on FAILED state', async () => {
      const payment = {
        id: 'pay-2',
        tenantId: 'tenant-1',
        subscriptionId: 'sub-2',
        status: PaymentStatus.PENDING,
        providerRef: 'inv-456',
        metadata: {},
      };
      mockPaymentRepository.findOne.mockResolvedValue(payment);
      mockPaymentRepository.save.mockResolvedValue(payment);

      const subscription = {
        id: 'sub-2',
        status: SubscriptionStatus.TRIALING,
      };
      mockSubscriptionRepository.findOne.mockResolvedValue(subscription);
      mockSubscriptionRepository.save.mockResolvedValue(subscription);

      await service.handlePaymentCallback({
        invoice_id: 'inv-456',
        state: 'FAILED',
      });

      expect(payment.status).toBe(PaymentStatus.FAILED);
      expect(subscription.status).toBe(SubscriptionStatus.PAST_DUE);
    });

    it('should silently return for unknown invoice', async () => {
      mockPaymentRepository.findOne.mockResolvedValue(null);

      await expect(
        service.handlePaymentCallback({ invoice_id: 'unknown', state: 'COMPLETE' }),
      ).resolves.toBeUndefined();
    });
  });
});
