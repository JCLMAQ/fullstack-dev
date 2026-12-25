import jwtConfig from '@be/jwtconfig';
import { PrismaClientService } from '@db/prisma-client';
import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { currentSession, principal } from './session';

@Injectable()
export class AccessSessionService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(jwtConfig.KEY)
    private readonly config: ConfigType<typeof jwtConfig>,
    private readonly prisma: PrismaClientService,
  ) {}

  async verify(token: string) {
    const payload = await this.jwt.verifyAsync(token, this.config);
    return principal(await currentSession(this.prisma, payload, 'access'));
  }
}
