import { Controller, Post, Body, Headers, HttpCode, HttpStatus, ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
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

      // NOTE: This computes the HMAC over the re-serialized JSON body. If Intasend signs
      // over raw request bytes, differences in key order or whitespace may cause false
      // rejections. A more robust approach would capture req.rawBody via NestJS's raw body
      // option and compute the HMAC over that instead.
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
      // In production, refuse to process webhooks without a configured secret
      const nodeEnv = this.configService.get<string>('NODE_ENV', process.env.NODE_ENV || '');
      if (nodeEnv === 'production') {
        this.logger.error(
          'INTASEND_WEBHOOK_SECRET is not configured. Rejecting webhook in production mode.',
        );
        throw new ServiceUnavailableException(
          'Webhook signature verification is not configured. Contact the administrator.',
        );
      }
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
