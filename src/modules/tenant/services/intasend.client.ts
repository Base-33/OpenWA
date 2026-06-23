import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { request } from 'undici';
import { createLogger } from '../../../common/services/logger.service';

export interface StkPushResponse {
  invoice: {
    invoice_id: string;
    state: string;
  };
}

export interface PaymentStatusResponse {
  invoice: {
    invoice_id: string;
    state: string;
    mpesa_reference?: string;
  };
}

@Injectable()
export class IntasendClient {
  private readonly logger = createLogger('IntasendClient');
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('billing.intasend.apiKey', '');
    const environment = this.configService.get<string>('billing.intasend.environment', 'sandbox');
    this.baseUrl =
      environment === 'live' ? 'https://payment.intasend.com' : 'https://sandbox.intasend.com';
  }

  async initiateStkPush(phone: string, amount: number, reference: string): Promise<StkPushResponse> {
    const url = `${this.baseUrl}/api/v1/payment/mpesa-stk-push/`;

    this.logger.log(`Initiating STK Push for ${phone}, amount: ${amount} KES, ref: ${reference}`);

    const { statusCode, body } = await request(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount,
        phone_number: phone,
        api_ref: reference,
        narrative: `Tuma subscription payment - ${reference}`,
      }),
    });

    const responseText = await body.text();

    if (statusCode < 200 || statusCode >= 300) {
      this.logger.error(`Intasend STK Push failed: ${statusCode} - ${responseText}`);
      throw new Error(`Intasend STK Push failed with status ${statusCode}: ${responseText}`);
    }

    const data = JSON.parse(responseText) as StkPushResponse;
    this.logger.log(`STK Push initiated successfully, invoice_id: ${data.invoice.invoice_id}`);
    return data;
  }

  async getPaymentStatus(invoiceId: string): Promise<PaymentStatusResponse> {
    const url = `${this.baseUrl}/api/v1/payment/status/`;

    const { statusCode, body } = await request(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ invoice_id: invoiceId }),
    });

    const responseText = await body.text();

    if (statusCode < 200 || statusCode >= 300) {
      this.logger.error(`Intasend status check failed: ${statusCode} - ${responseText}`);
      throw new Error(`Intasend status check failed with status ${statusCode}: ${responseText}`);
    }

    return JSON.parse(responseText) as PaymentStatusResponse;
  }
}
