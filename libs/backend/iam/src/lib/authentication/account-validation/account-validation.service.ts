import { TokenType } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { I18nService } from 'nestjs-i18n';
import { AuthResponse } from '../dto/account-validation.dto/account-validation.dto';

@Injectable()
export class AccountValidationService {
  constructor(
    private readonly prisma: PrismaClientService,
    private readonly i18n: I18nService,
  ) {}

  /**
   * Send account validation email with token
   */
  async sendAccountValidationEmail(
    email: string,
    lang = 'en',
  ): Promise<AuthResponse> {
    // Find user by email
    const db = await this.prisma.getPrisma8();
    const user =
      (await db.orm.public.User.where({ email: email.toLowerCase() }).first()) ?? null;

    if (!user) {
      return {
        success: false,
        message: await this.i18n.translate('auths.EMAIL_NOT_FOUND', { lang }),
      };
    }

    // Check if account is already validated
    if (user.isValidated) {
      return {
        success: false,
        message: await this.i18n.translate(
          'auths.ACCOUNT_VALIDATION_ALREADY_DONE',
          { lang },
        ),
      };
    }

    try {
      // Generate validation token
      const token = this.generateToken();
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24); // 24 hours expiry

      // Save token to database
      await db.orm.public.Token.create({
        tokenId: token,
        type: TokenType.ACCOUNT,
        userId: user.id,
        expiration: expiresAt,
        valid: true,
      });

      // TODO: Send email with validation link
      // This should integrate with the existing mail service
      // await this.mailService.sendAccountValidationEmail(user.email, token);

      return {
        success: true,
        message: await this.i18n.translate(
          'auths.ACCOUNT_VALIDATION_EMAIL_SENT',
          { lang },
        ),
      };
    } catch {
      return {
        success: false,
        message: await this.i18n.translate(
          'auths.ACCOUNT_VALIDATION_EMAIL_NOT_SENT',
          { lang },
        ),
      };
    }
  }

  /**
   * Validate account using token
   */
  async validateAccount(token: string, lang = 'en'): Promise<AuthResponse> {
    try {
      const db = await this.prisma.getPrisma8();
      const validated = await db.transaction(async (tx) => {
        const eligibleTokens = tx.orm.public.Token
          .where({ tokenId: token, type: TokenType.ACCOUNT, valid: true })
          .where((record) => record.expiration.gte(new Date()));
        const tokenRecord = await eligibleTokens.select('id', 'userId').first();
        if (!tokenRecord) return false;

        const consumed = await eligibleTokens.where({ id: tokenRecord.id })
          .updateAndCount({ valid: false });
        if (!consumed) return false;

        const user = await tx.orm.public.User.where({ id: tokenRecord.userId })
          .updateFirst({ isValidated: new Date() });
        if (!user) throw new Error('User not found');
        return true;
      });

      if (!validated) {
        return {
          success: false,
          message: await this.i18n.translate(
            'auths.ACCOUNT_VALIDATION_INVALID_TOKEN',
            { lang },
          ),
        };
      }

      return {
        success: true,
        message: await this.i18n.translate('auths.ACCOUNT_VALIDATION_SUCCESS', {
          lang,
        }),
      };
    } catch {
      return {
        success: false,
        message: await this.i18n.translate('auths.ACCOUNT_VALIDATION_FAIL', {
          lang,
        }),
      };
    }
  }

  /**
   * Generate secure random token
   */
  private generateToken(): string {
    return randomBytes(32).toString('hex');
  }
}
