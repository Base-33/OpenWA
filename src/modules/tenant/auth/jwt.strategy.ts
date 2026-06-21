import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';

export interface JwtPayload {
  sub: string; // tenantId
  email: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'tenant-jwt') {
  constructor(configService: ConfigService) {
    const secret = configService.get<string>('tenantAuth.jwtSecret', 'tuma-dev-secret');
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  validate(payload: JwtPayload): { tenantId: string; email: string } {
    return { tenantId: payload.sub, email: payload.email };
  }
}
