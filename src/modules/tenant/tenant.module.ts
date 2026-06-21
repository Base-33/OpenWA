import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Tenant } from './entities/tenant.entity';
import { TenantApiKey } from './entities/tenant-api-key.entity';
import { TenantSession } from './entities/tenant-session.entity';
import { TenantService } from './tenant.service';
import { TenantController } from './tenant.controller';
import { TenantAuthController } from './tenant-auth.controller';
import { TenantApiKeysController } from './tenant-api-keys.controller';
import { JwtStrategy } from './auth/jwt.strategy';
import { TenantApiKeyGuard } from './guards/tenant-api-key.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([Tenant, TenantApiKey, TenantSession], 'tenant'),
    PassportModule.register({ defaultStrategy: 'tenant-jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('tenantAuth.jwtSecret', 'tuma-dev-secret'),
        signOptions: { expiresIn: configService.get<string>('tenantAuth.jwtExpiresIn', '24h') as '24h' },
      }),
    }),
  ],
  controllers: [TenantAuthController, TenantApiKeysController, TenantController],
  providers: [TenantService, JwtStrategy, TenantApiKeyGuard],
  exports: [TenantService, TenantApiKeyGuard],
})
export class TenantModule {}
