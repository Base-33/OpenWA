import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Tenant } from './entities/tenant.entity';
import { TenantApiKey } from './entities/tenant-api-key.entity';
import { TenantSession } from './entities/tenant-session.entity';
import { UsageRecord } from './entities/usage-record.entity';
import { Subscription } from './entities/subscription.entity';
import { Payment } from './entities/payment.entity';
import { TenantService } from './tenant.service';
import { UsageService } from './services/usage.service';
import { RateLimiterService } from './services/rate-limiter.service';
import { AntiBanService } from './services/anti-ban.service';
import { BillingService } from './services/billing.service';
import { IntasendClient } from './services/intasend.client';
import { TenantController } from './tenant.controller';
import { TenantAuthController } from './tenant-auth.controller';
import { TenantApiKeysController } from './tenant-api-keys.controller';
import { V1MessagesController } from './controllers/v1-messages.controller';
import { V1SessionsController } from './controllers/v1-sessions.controller';
import { V1WebhooksController } from './controllers/v1-webhooks.controller';
import { V1AccountController } from './controllers/v1-account.controller';
import { V1BillingController } from './controllers/v1-billing.controller';
import { BillingWebhookController } from './controllers/billing-webhook.controller';
import { JwtStrategy } from './auth/jwt.strategy';
import { TenantApiKeyGuard } from './guards/tenant-api-key.guard';
import { SessionModule } from '../session/session.module';
import { MessageModule } from '../message/message.module';
import { WebhookModule } from '../webhook/webhook.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Tenant, TenantApiKey, TenantSession, UsageRecord, Subscription, Payment], 'tenant'),
    PassportModule.register({ defaultStrategy: 'tenant-jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('tenantAuth.jwtSecret', 'tuma-dev-secret'),
        signOptions: { expiresIn: configService.get<string>('tenantAuth.jwtExpiresIn', '24h') as '24h' },
      }),
    }),
    SessionModule,
    MessageModule,
    WebhookModule,
  ],
  controllers: [
    TenantAuthController,
    TenantApiKeysController,
    TenantController,
    V1MessagesController,
    V1SessionsController,
    V1WebhooksController,
    V1AccountController,
    V1BillingController,
    BillingWebhookController,
  ],
  providers: [TenantService, UsageService, RateLimiterService, AntiBanService, BillingService, IntasendClient, JwtStrategy, TenantApiKeyGuard],
  exports: [TenantService, TenantApiKeyGuard, BillingService],
})
export class TenantModule {}
