import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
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

  constructor(private readonly billingService: BillingService) {}

  @Post('intasend')
  @HttpCode(HttpStatus.OK)
  async handleIntasendWebhook(@Body() payload: IntasendWebhookPayload) {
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
