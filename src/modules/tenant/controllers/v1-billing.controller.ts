import { Controller, Post, Get, Body, UseGuards } from '@nestjs/common';
import { Public } from '../../auth/decorators/auth.decorators';
import { TenantApiKeyGuard } from '../guards/tenant-api-key.guard';
import { CurrentTenant } from '../decorators/current-tenant.decorator';
import { BillingService } from '../services/billing.service';
import { SubscribeDto } from '../dto/subscribe.dto';
import { PayDto } from '../dto/pay.dto';
import { PLAN_PRICING } from '../constants/plans';
import { TenantPlan } from '../entities/tenant.entity';

@Public()
@UseGuards(TenantApiKeyGuard)
@Controller('api/v1/billing')
export class V1BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Post('subscribe')
  async subscribe(
    @CurrentTenant() tenant: { tenantId: string },
    @Body() dto: SubscribeDto,
  ) {
    const subscription = await this.billingService.createSubscription(tenant.tenantId, dto.plan);

    // For paid plans, initiate M-Pesa payment
    if (dto.plan !== TenantPlan.FREE) {
      const pricing = PLAN_PRICING[dto.plan];
      const payment = await this.billingService.initiatePayment(
        tenant.tenantId,
        pricing.priceKes,
        dto.phoneNumber,
      );

      return {
        subscription: {
          id: subscription.id,
          plan: subscription.plan,
          status: subscription.status,
          currentPeriodStart: subscription.currentPeriodStart,
          currentPeriodEnd: subscription.currentPeriodEnd,
          messageLimit: subscription.messageLimit,
        },
        payment: {
          id: payment.id,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          providerRef: payment.providerRef,
        },
        message: 'M-Pesa STK Push sent. Please complete payment on your phone.',
      };
    }

    return {
      subscription: {
        id: subscription.id,
        plan: subscription.plan,
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        messageLimit: subscription.messageLimit,
      },
      message: 'Free plan activated successfully.',
    };
  }

  @Get('subscription')
  async getSubscription(@CurrentTenant() tenant: { tenantId: string }) {
    const subscription = await this.billingService.getSubscription(tenant.tenantId);

    if (!subscription) {
      return { subscription: null, message: 'No active subscription found.' };
    }

    return {
      subscription: {
        id: subscription.id,
        plan: subscription.plan,
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        messageLimit: subscription.messageLimit,
        messagesUsed: subscription.messagesUsed,
      },
    };
  }

  @Post('pay')
  async pay(
    @CurrentTenant() tenant: { tenantId: string },
    @Body() dto: PayDto,
  ) {
    const payment = await this.billingService.initiatePayment(
      tenant.tenantId,
      dto.amount,
      dto.phoneNumber,
    );

    return {
      payment: {
        id: payment.id,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        providerRef: payment.providerRef,
      },
      message: 'M-Pesa STK Push sent. Please complete payment on your phone.',
    };
  }

  @Get('payments')
  async getPayments(@CurrentTenant() tenant: { tenantId: string }) {
    const payments = await this.billingService.getPaymentHistory(tenant.tenantId);

    return {
      payments: payments.map((p) => ({
        id: p.id,
        amount: p.amount,
        currency: p.currency,
        status: p.status,
        mpesaRef: p.mpesaRef,
        providerRef: p.providerRef,
        createdAt: p.createdAt,
      })),
    };
  }
}
