import type { User } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateSecret, verify } from 'otplib';
@Injectable()
export class OtpAuthenticationService {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaClientService,
  ) {}

  async generateSecret(email: string) {
    const secret = generateSecret();
    const appName = this.configService.getOrThrow('TFA_APP_NAME');
    const uri = `otpauth://totp/${encodeURIComponent(appName)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(appName)}`;
    return {
      uri,
      secret,
    };
  }

  async consumeCode(
    code: string,
    user: Pick<User, 'id' | 'authVersion' | 'tfaSecret' | 'lastTotpStep'>,
  ) {
    if (!user.tfaSecret || !/^\d{6}$/.test(code)) return false;
    const result = await verify({
      secret: user.tfaSecret,
      token: code,
      strategy: 'totp',
    });
    if (
      !result.valid ||
      !('timeStep' in result) ||
      (user.lastTotpStep !== null && result.timeStep <= user.lastTotpStep)
    )
      return false;

    // A concurrent login can consume the same step only once.
    const count = await this.prisma.db.orm.public.User.where({
      id: user.id,
      authVersion: user.authVersion,
      isTfaEnable: true,
      lastTotpStep: user.lastTotpStep,
    }).updateAndCount({ lastTotpStep: result.timeStep });
    return count === 1;
  }

  async enableTfaForUser(id: string, authVersion: number, secret: string) {
    const count = await this.prisma.db.orm.public.User.where({
      id,
      authVersion,
      isTfaEnable: false,
    }).updateAndCount({
      tfaSecret: secret,
      isTfaEnable: true,
      lastTotpStep: null,
      authVersion: authVersion + 1,
    });
    if (!count) throw new UnauthorizedException();
  }
}
