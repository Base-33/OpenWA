import { IsEnum, IsNotEmpty, IsString, Matches } from 'class-validator';
import { TenantPlan } from '../entities/tenant.entity';

export class SubscribeDto {
  @IsEnum(TenantPlan)
  @IsNotEmpty()
  plan: TenantPlan;

  @IsString()
  @IsNotEmpty()
  @Matches(/^(?:\+?254|0)\d{9}$/, {
    message: 'phoneNumber must be a valid Kenyan phone number (e.g. +254712345678 or 0712345678)',
  })
  phoneNumber: string;
}
