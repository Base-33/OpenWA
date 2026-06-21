import { Controller, Post, Body, Headers, HttpCode, HttpStatus, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { Public } from '../../auth/decorators/auth.decorators';
import { BillingService } from '../services/billing.service';
import { createLogger } from '../../../common/services/logger.service';

interface IntasendWebhookPayload {
  invoice_id: string;
  state: string;
  mpesa_reference?: string;
  api_ref?: string;
  failed_reason?: string;
  [key: string]: unknown;
}

@Public()
@Controller('api/webhooks')
export class BillingWebhookController {
  private readonly logger = createLogger('BillingWebhookController');
  private readonly webhookSecret: string;

  constructor(
    private readonly billingService: BillingService,
    private readonly configService: ConfigService,
  ) {
    this.webhookSecret = this.configService.get<string>('billing.intasend.webhookSecret', '');
  }

  @Post('intasend')
  @HttpCode(HttpStatus.OK)
  async handleIntasendWebhook(
    @Body() payload: IntasendWebhookPayload,
    @Headers('x-intasend-signature') signature?: string,
  ) {
    // Verify webhook signature when a secret is configured
    if (this.webhookSecret) {
      if (!signature) {
        this.logger.warn('Intasend webhook rejected: missing signature header');
        throw new ForbiddenException('Missing webhook signature');
      }

      const expectedSignature = crypto
        .createHmac('sha256', this.webhookSecret)
        .update(JSON.stringify(payload))
        .digest('hex');

      const isValid = crypto.timingSafeEqual(
        Buffer.from(signature, 'hex'),
        Buffer.from(expectedSignature, 'hex'),
      );

      if (!isValid) {
        this.logger.warn(`Intasend webhook rejected: invalid signature for invoice_id=${payload.invoice_id}`);
        throw new ForbiddenException('Invalid webhook signature');
      }
    } else {
      this.logger.warn(
        'INTASEND_WEBHOOK_SECRET is not configured. Webhook signature verification is disabled. ' +
        'Set INTASEND_WEBHOOK_SECRET in production to prevent spoofed payment callbacks.',
      );
    }

    this.logger.log(`Received Intasend webhook: invoice_id=${payload.invoice_id}, state=${payload.state}`);

    try {
      await this.billingService.handlePaymentCallback({
        invoice_id: payload.invoice_id,
        state: payload.state,
        mpesa_reference: payload.mpesa_reference,
      });
    } catch (error) {
      this.logger.error(`Error processing Intasend webhook: ${String(error)}`);
    }

    // Always return 200 to Intasend to acknowledge receipt
    return { received: true };
  }
}
