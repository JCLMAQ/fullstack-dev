import { REQUEST_USER_KEY } from '@be/common';
import { PrismaClientService } from '@db/prisma-client';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../../../authorization/decorators/public.decorator';

import { principal } from '../../session';
import { ApiKeysService } from '../../api-keys/api-keys.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly apiKeysService: ApiKeysService,
    private prisma: PrismaClientService,
    private reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.get(IS_PUBLIC_KEY, context.getHandler());
    if (isPublic) {
      return true;
    }
    const request = context.switchToHttp().getRequest();
    const apiKey = this.extractKeyFromHeader(request);
    if (!apiKey) {
      throw new UnauthorizedException('no API key (or empty API key)');
    }
    const apiKeyEntityId = this.apiKeysService.extractIdFromApiKey(apiKey);
    try {
      const db = this.prisma.db;
      const apiKeyEntity =
        (await db.orm.public.ApiKey.where({
          uuid: apiKeyEntityId,
          isDeleted: 0,
          isDeletedDT: null,
        })
          .include('user')
          .first()) ?? null;

      if (
        !apiKeyEntity ||
        !(await this.apiKeysService.validate(apiKey, apiKeyEntity.key))
      ) {
        throw new UnauthorizedException();
      }
      const { user } = apiKeyEntity;
      if (user.isDeleted !== 0 || user.isDeletedDT || user.isSuspended)
        throw new UnauthorizedException();
      request[REQUEST_USER_KEY] = principal(user);
    } catch {
      throw new UnauthorizedException('API key validation failed');
    }
    return true;
  }

  private extractKeyFromHeader(request: Request): string | undefined {
    const [type, key] = request.headers.authorization?.split(' ') ?? [];
    return type === 'ApiKey' ? key : undefined;
  }
}
