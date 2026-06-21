import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subscription, SubscriptionStatus } from '../entities/subscription.entity';
import { Payment, PaymentStatus } from '../entities/payment.entity';
import { Tenant, TenantPlan } from '../entities/tenant.entity';
import { IntasendClient } from './intasend.client';
import { PLAN_PRICING } from '../constants/plans';
import { createLogger } from '../../../common/services/logger.service';

@Injectable()
export class BillingService {
  private readonly logger = createLogger('BillingService');

  constructor(
    @InjectRepository(Subscription, 'tenant')
    private readonly subscriptionRepository: Repository<Subscription>,
    @InjectRepository(Payment, 'tenant')
    private readonly paymentRepository: Repository<Payment>,
    @InjectRepository(Tenant, 'tenant')
    private readonly tenantRepository: Repository<Tenant>,
    private readonly intasendClient: IntasendClient,
  ) {}

  async createSubscription(tenantId: string, plan: TenantPlan): Promise<Subscription> {
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    // Check if there's already an active subscription
    const existing = await this.subscriptionRepository.findOne({
      where: { tenantId, status: SubscriptionStatus.ACTIVE },
    });
    if (existing) {
      throw new BadRequestException('Tenant already has an active subscription. Cancel the current one first.');
    }

    const pricing = PLAN_PRICING[plan];
    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    const subscription = this.subscriptionRepository.create({
      tenantId,
      plan,
      status: plan === TenantPlan.FREE ? SubscriptionStatus.ACTIVE : SubscriptionStatus.TRIALING,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      messageLimit: pricing.monthlyMessageLimit,
      messagesUsed: 0,
    });

    const saved = await this.subscriptionRepository.save(subscription);

    // For free plan, activate immediately and update tenant plan
    if (plan === TenantPlan.FREE) {
      tenant.plan = plan;
      await this.tenantRepository.save(tenant);
    }

    this.logger.log(`Subscription created for tenant ${tenantId}, plan: ${plan}`);
    return saved;
  }

  async initiatePayment(tenantId: string, amount: number, phone: string): Promise<Payment> {
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    const subscription = await this.subscriptionRepository.findOne({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });

    const payment = this.paymentRepository.create({
      tenantId,
      subscriptionId: subscription?.id || null,
      amount,
      currency: 'KES',
      provider: 'intasend',
      status: PaymentStatus.PENDING,
      metadata: { phone },
    });

    const savedPayment = await this.paymentRepository.save(payment);

    try {
      const response = await this.intasendClient.initiateStkPush(phone, amount, savedPayment.id);
      savedPayment.providerRef = response.invoice.invoice_id;
      await this.paymentRepository.save(savedPayment);
    } catch (error) {
      savedPayment.status = PaymentStatus.FAILED;
      savedPayment.metadata = { ...savedPayment.metadata, error: String(error) };
      await this.paymentRepository.save(savedPayment);
      throw new BadRequestException('Failed to initiate M-Pesa payment. Please try again.');
    }

    this.logger.log(`Payment initiated for tenant ${tenantId}, amount: ${amount} KES`);
    return savedPayment;
  }

  async handlePaymentCallback(payload: {
    invoice_id: string;
    state: string;
    mpesa_reference?: string;
  }): Promise<void> {
    const { invoice_id, state, mpesa_reference } = payload;

    const payment = await this.paymentRepository.findOne({
      where: { providerRef: invoice_id },
    });

    if (!payment) {
      this.logger.warn(`Payment callback received for unknown invoice: ${invoice_id}`);
      return;
    }

    if (state === 'COMPLETE') {
      payment.status = PaymentStatus.COMPLETED;
      payment.mpesaRef = mpesa_reference || null;
      await this.paymentRepository.save(payment);

      // Activate the subscription
      await this.activateSubscription(payment.tenantId, payment.subscriptionId);
      this.logger.log(`Payment completed for tenant ${payment.tenantId}, mpesa_ref: ${mpesa_reference}`);
    } else if (state === 'FAILED') {
      payment.status = PaymentStatus.FAILED;
      payment.metadata = { ...payment.metadata, failureState: state };
      await this.paymentRepository.save(payment);

      // Mark subscription as past_due if it exists
      if (payment.subscriptionId) {
        const subscription = await this.subscriptionRepository.findOne({
          where: { id: payment.subscriptionId },
        });
        if (subscription && subscription.status !== SubscriptionStatus.ACTIVE) {
          subscription.status = SubscriptionStatus.PAST_DUE;
          await this.subscriptionRepository.save(subscription);
        }
      }

      this.logger.warn(`Payment failed for tenant ${payment.tenantId}, invoice: ${invoice_id}`);
    }
  }

  async getSubscription(tenantId: string): Promise<Subscription | null> {
    return this.subscriptionRepository.findOne({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async cancelSubscription(tenantId: string): Promise<Subscription> {
    const subscription = await this.subscriptionRepository.findOne({
      where: { tenantId, status: SubscriptionStatus.ACTIVE },
    });

    if (!subscription) {
      throw new NotFoundException('No active subscription found');
    }

    subscription.status = SubscriptionStatus.CANCELLED;
    const saved = await this.subscriptionRepository.save(subscription);

    // Downgrade tenant to free plan
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (tenant) {
      tenant.plan = TenantPlan.FREE;
      await this.tenantRepository.save(tenant);
    }

    this.logger.log(`Subscription cancelled for tenant ${tenantId}`);
    return saved;
  }

  async getPaymentHistory(tenantId: string): Promise<Payment[]> {
    return this.paymentRepository.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  private async activateSubscription(tenantId: string, subscriptionId: string | null): Promise<void> {
    if (!subscriptionId) return;

    const subscription = await this.subscriptionRepository.findOne({
      where: { id: subscriptionId },
    });

    if (!subscription) return;

    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    subscription.status = SubscriptionStatus.ACTIVE;
    subscription.currentPeriodStart = now;
    subscription.currentPeriodEnd = periodEnd;
    subscription.messagesUsed = 0;
    await this.subscriptionRepository.save(subscription);

    // Update tenant plan
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (tenant) {
      tenant.plan = subscription.plan;
      await this.tenantRepository.save(tenant);
    }
  }
}
