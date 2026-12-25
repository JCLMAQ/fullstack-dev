import type { ActiveUserData } from '@be/common';
import type { PermissionClaim, Role, User } from '@db/prisma';
import type { PrismaClientService } from '@db/prisma-client';
import { UnauthorizedException } from '@nestjs/common';

export type SessionUser = Pick<User, 'id' | 'email' | 'authVersion'> & {
  Roles: readonly (Role | null)[] | null;
  Permissions: readonly (PermissionClaim | null)[] | null;
};

export function principal(user: SessionUser): ActiveUserData {
  return {
    sub: user.id,
    email: user.email,
    authVersion: user.authVersion,
    role: user.Roles?.filter((role) => role !== null) ?? [],
    permissions:
      user.Permissions?.filter((permission) => permission !== null) ?? [],
  };
}

export async function currentSession(
  prisma: PrismaClientService,
  payload: Record<string, unknown>,
  kind: 'access' | 'refresh',
) {
  const { sub, authVersion } = payload;
  if (
    payload['kind'] !== kind ||
    typeof sub !== 'string' ||
    !sub ||
    typeof authVersion !== 'number' ||
    !Number.isSafeInteger(authVersion)
  ) {
    throw new UnauthorizedException();
  }
  const user = await prisma.db.orm.public.User.where({
    id: sub,
    authVersion,
    isDeleted: 0,
    isDeletedDT: null,
    isSuspended: null,
  })
    .select('id', 'email', 'Roles', 'Permissions', 'authVersion')
    .first();
  if (!user) throw new UnauthorizedException();
  return user;
}
