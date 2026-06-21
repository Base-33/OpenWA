import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { Public } from '../auth/decorators/auth.decorators';
import { TenantService } from './tenant.service';
import { RegisterDto, LoginDto } from './dto';

@Controller('api/tenant/auth')
export class TenantAuthController {
  constructor(private readonly tenantService: TenantService) {}

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    const { tenant, accessToken } = await this.tenantService.register(dto);
    return {
      id: tenant.id,
      name: tenant.name,
      email: tenant.email,
      plan: tenant.plan,
      accessToken,
    };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto) {
    const { tenant, accessToken } = await this.tenantService.login(dto);
    return {
      id: tenant.id,
      name: tenant.name,
      email: tenant.email,
      plan: tenant.plan,
      accessToken,
    };
  }
}
