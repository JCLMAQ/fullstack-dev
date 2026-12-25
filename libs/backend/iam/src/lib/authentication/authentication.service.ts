import { HashingService } from '@be/common';
import jwtConfig from '@be/jwtconfig';
import { Gender, Role, User } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import {
    ConflictException,
    Inject,
    Injectable,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { currentSession, principal, type SessionUser } from './session';
import { ApiKeysService } from './api-keys/api-keys.service';
import { RefreshTokenDto } from './dto/refresh-token.dto/refresh-token.dto';
import { SignInDto } from './dto/sign-in.dto/sign-in.dto';
import { SignUpDto } from './dto/sign-up.dto/sign-up.dto';
import { OtpAuthenticationService } from './otp-authentication/otp-authentication.service';
import { InvalidatedRefreshTokenError } from './refresh-token-ids.storage/invalid-refresh-token.error';
import { RefreshTokenIdsStorage } from './refresh-token-ids.storage/refresh-token-ids.storage';

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  return ('sqlState' in error && error.sqlState === '23505') ||
    ('code' in error && error.code === '23505') ||
    ('cause' in error && error.cause !== error && isUniqueViolation(error.cause));
}

@Injectable()
export class AuthenticationService {
  constructor(
    private readonly hashingService: HashingService,
    private readonly jwtService: JwtService,
    @Inject(jwtConfig.KEY)
    private readonly jwtConfiguration: ConfigType<typeof jwtConfig>,
    private readonly refreshTokenIdsStorage: RefreshTokenIdsStorage,
    private readonly apiKeysService: ApiKeysService,
    private readonly otpAuthService: OtpAuthenticationService,
    private readonly prisma: PrismaClientService,
  ) {}

  /**
   * Invalide les jetons de toutes les sessions pour l'utilisateur (déconnexion)
   */
  async logout(userId: string): Promise<void> {
    const db = this.prisma.db;
    await db.execute(db.raw.sql`
      UPDATE "public"."User" SET "authVersion" = "authVersion" + 1 WHERE id = ${userId}
    `.affectedCount().build());
  }


  async emailCheck(email: string): Promise<boolean> {
      try {
        console.log('🔎 [AuthService] Recherche email:', email);
        const db = this.prisma.db;
        const user =
          (await db.orm.public.User.where({ email: email.toLowerCase() }).select('id').first()) ?? null;
        console.log('👤 [AuthService] User trouvé:', user ? `Oui (id: ${user.id})` : 'Non');
        const exists = !!user;
        console.log('✅ [AuthService] Résultat:', exists);
        return exists;
      } catch (error) {
        console.error('❌ [AuthService] Erreur lors de la recherche:', error);
        return false;
      }
    }

  async signUp(signUpDto: SignUpDto) {
    try {
      const password = await this.hashingService.hash(signUpDto.password);
      // Create the UserApiKey
      const uuid = randomUUID();
      const payload = await this.apiKeysService.createAndHash(uuid);
      const key = payload.hashedKey;

      await this.createAccount({ email: signUpDto.email }, password, key, uuid);
      const apiUserKey = payload.apiKey;
      return { apiUserKey };
    } catch (err: unknown) {
      if (isUniqueViolation(err)) {
        throw new ConflictException();
      }
      throw err;
    }
  }

  /**
   * Extended sign up with additional profile information (compatible with AUTHS)
   */
  async signUpExtended(signUpDto: {
    email: string;
    password: string;
    verifyPassword: string;
    lastName?: string;
    firstName?: string;
    nickName?: string;
    Gender?: Gender;
    languageCode?: string;
    Roles?: Role[];
  }) {
    try {
      // Verify password confirmation
      if (signUpDto.password !== signUpDto.verifyPassword) {
        throw new ConflictException('Passwords do not match');
      }

      const password = await this.hashingService.hash(signUpDto.password);
      // Create the UserApiKey
      const uuid = randomUUID();
      const payload = await this.apiKeysService.createAndHash(uuid);
      const key = payload.hashedKey;

      // Find language by code if provided
      let languageId: number | undefined;
      if (signUpDto.languageCode) {
        const db = this.prisma.db;
        const language =
          (await db.orm.public.Language.where({ code: signUpDto.languageCode }).select('id').first()) ??
          null;
        if (language) {
          languageId = language.id;
        }
      }

      const user = await this.createAccount({
        email: signUpDto.email.toLowerCase(),
        lastName: signUpDto.lastName || null,
        firstName: signUpDto.firstName || null,
        nickName: signUpDto.nickName || null,
        Gender: signUpDto.Gender || null,
        languageId: languageId || null,
      }, password, key, uuid);
      const apiUserKey = payload.apiKey;

      return {
        user: user.id,
        apiUserKey,
        success: true,
      };
    } catch (err: unknown) {
      if (isUniqueViolation(err)) {
        throw new ConflictException('User already exists');
      }
      throw err;
    }
  }

  private async createAccount(
    fields: Pick<User, 'email'> &
      Partial<Pick<User, 'lastName' | 'firstName' | 'nickName' | 'Gender' | 'languageId'>>,
    pwdHash: string,
    key: string,
    uuid: string,
  ): Promise<Pick<User, 'id'>> {
    const db = this.prisma.db;
    return db.transaction(async (tx) => {
      const user = await tx.orm.public.User.select('id', 'email').create(fields);
      await tx.orm.public.UserSecret.create({ userId: user.email, pwdHash });
      await tx.orm.public.ApiKey.create({ userId: user.id, key, uuid });
      return user;
    });
  }

  async signIn(signInDto: SignInDto) {
    const db = this.prisma.db;
    const user =
      (await db.orm.public.User.where({ email: signInDto.email, isDeleted: 0, isDeletedDT: null, isSuspended: null })
        .select('id', 'email', 'authVersion', 'Roles', 'Permissions', 'isTfaEnable', 'tfaSecret', 'lastTotpStep')
        .include('userSecret', secret => secret.select('pwdHash'))
        .first()) ?? null;
    if (!user) {
      throw new UnauthorizedException('User does not exists');
    }
    if (!user.userSecret?.pwdHash) {
      throw new UnauthorizedException('Password is not configured for this user');
    }
    const isEqual = await this.hashingService.compare(
      signInDto.password,
      user.userSecret.pwdHash,
    );

    if (!isEqual) {
      throw new UnauthorizedException('Password does not match');
    }

    if (user.isTfaEnable) {
      if (!signInDto.tfaCode || !user.tfaSecret) {
        throw new UnauthorizedException('2FA code is required');
      }
      const isValid = await this.otpAuthService.consumeCode(signInDto.tfaCode, user);
      if (!isValid) {
        throw new UnauthorizedException('Invalid 2FA code');
      }
    }
    return await this.generateTokens(user);
  }

  async verifyPassword(signInDto: SignInDto): Promise<boolean> {
    const db = this.prisma.db;
    const user =
      (await db.orm.public.User.where({ email: signInDto.email, isDeleted: 0, isDeletedDT: null, isSuspended: null })
        .select('id')
        .include('userSecret', secret => secret.select('pwdHash'))
        .first()) ?? null;
    if (!user) {
      console.log('❌ [AuthService] User does not exist for email:', signInDto.email);
      return false;
    }
    if (!user.userSecret?.pwdHash) {
      console.log('❌ [AuthService] User has no password hash for email:', signInDto.email);
      return false;
    }
    const isEqual = await this.hashingService.compare(
      signInDto.password,
      user.userSecret.pwdHash,
    );

    if (!isEqual) {
      console.log('❌ [AuthService] Password does not match for email:', signInDto.email);
      return false;
    }

    console.log('✅ [AuthService] Password verified successfully for email:', signInDto.email);
    return true;
  }

  private async generateTokens(user: SessionUser, previousId?: string) {
    const refreshTokenId = randomUUID();
    const [accessToken, refreshToken] = await Promise.all([
      this.signToken(
        user.id,
        this.jwtConfiguration.accessTokenTtl,
        { ...principal(user), kind: 'access' },
      ),
      this.signToken(user.id, this.jwtConfiguration.refreshTokenTtl, {
        kind: 'refresh', authVersion: user.authVersion, refreshTokenId,
      }),
    ]);
    if (previousId !== undefined) {
      await this.refreshTokenIdsStorage.rotate(user.id, previousId, refreshTokenId);
    } else {
      await this.refreshTokenIdsStorage.insert(user.id, refreshTokenId);
    }
    return {
      accessToken,
      refreshToken,
    };
  }

  async refreshTokens(refreshTokenDto: RefreshTokenDto) {
    try {
      const payload = await this.jwtService.verifyAsync<Record<string, unknown>>(refreshTokenDto.refreshToken, {
        secret: this.jwtConfiguration.secret,
        audience: this.jwtConfiguration.audience,
        issuer: this.jwtConfiguration.issuer,
      });
      const user = await currentSession(this.prisma, payload, 'refresh');
      if (typeof payload['refreshTokenId'] !== 'string') throw new UnauthorizedException();
      return await this.generateTokens(user, payload['refreshTokenId']);
    } catch (err) {
      if (err instanceof InvalidatedRefreshTokenError) {
        // Take action: notify user that his refresh token might have been stolen?
        throw new UnauthorizedException(
          'Access denied, contact the Adminitrator',
        );
      }
      throw new UnauthorizedException(
        'Refresh token problem, contact the Adminitrator',
      );
    }
  }

  private async signToken<T>(userId: string, expiresIn: number, payload?: T) {
    return await this.jwtService.signAsync(
      {
        sub: userId,
        ...payload,
      },
      {
        audience: this.jwtConfiguration.audience,
        issuer: this.jwtConfiguration.issuer,
        secret: this.jwtConfiguration.secret,
        expiresIn,
      },
    );
  }
}
