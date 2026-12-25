import { HashingService } from '@be/common';
import { MailsService } from '@be/mails';
import { TokenType } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { I18nService } from 'nestjs-i18n';
import { AuthResponse } from '../dto/account-validation.dto/account-validation.dto';

@Injectable()
export class PasswordResetService {

   private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaClientService,
    private readonly hashingService: HashingService,
    private readonly i18n: I18nService,
    private readonly mailService: MailsService,
  ) {}

  /**
   *
   * Send forgot password email
   */
  async sendForgotPasswordEmail(
  email: string,
  lang = 'en',
): Promise<AuthResponse> {

console.log('\n🔍 [SERVICE] ===== Starting sendForgotPasswordEmail =====');
console.log('🔍 [SERVICE] Email:', email);
console.log('🔍 [SERVICE] Lang:', lang);

  this.logger.debug(`[START] sendForgotPasswordEmail for email: ${email}`);

  // Find user by email
  console.log('🔍 [SERVICE] Searching for user in database...');
  const db = this.prisma.db;
  const user =
    (await db.orm.public.User.where({ email: email.toLowerCase() }).first()) ?? null;
  console.log('🔍 [SERVICE] User found:', user ? `ID: ${user.id}` : 'NO USER FOUND');

  if (!user) {
    this.logger.warn(`Password reset requested for non-existent email: ${email}`);
    return {
      success: false,
      message: await this.i18n.translate('auths.EMAIL_NOT_FOUND', { lang }),
    };
  }

  this.logger.debug(`User found: ${user.id}, isDeleted: ${user.isDeleted}`);

  // Check if user is active
  if (user.isDeleted || user.isDeletedDT) {
    this.logger.warn(`Password reset requested for deleted user: ${user.id}`);
    return {
      success: false,
      message: await this.i18n.translate('auths.USER_DELETED', { lang }),
    };
  }

  try {
    this.logger.debug('Invalidating existing tokens...');

    const token = this.generateToken();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 2);

    const tokendata = await db.transaction(async (tx) => {
      // Serialize token issuance for this user.
      await tx.orm.public.User.where({ id: user.id }).forNoKeyUpdate().firstOrThrow();
      await tx.orm.public.Token.where({
        userId: user.id,
        type: TokenType.FORGOT,
        valid: true,
      }).updateAndCount({ valid: false });
      return tx.orm.public.Token.create({
        tokenId: token,
        type: TokenType.FORGOT,
        userId: user.id,
        expiration: expiresAt,
        valid: true,
      });
    });

    this.logger.debug(`Token saved with ID: ${tokendata.id}`);

    this.logger.log(`Generated forgot password token for user ${user.id}`);

    // Send email with reset link
    try {
      console.log('🔍 [SERVICE] About to call mailService.sendPasswordResetEmail');
      console.log('🔍 [SERVICE] Email:', user.email);
      console.log('🔍 [SERVICE] Token:', token.substring(0, 10) + '...');
      this.logger.debug(`Calling mailService.sendPasswordResetEmail for ${user.email}`);
      await this.mailService.sendPasswordResetEmail(user.email, token);
      console.log('✅ [SERVICE] Email sent successfully!');
      this.logger.log(`✅ Password reset email sent successfully to ${user.email}`);
    } catch (emailError) {
      console.error('❌ [SERVICE] Error sending email:', emailError);
      this.logger.error(
        `❌ Failed to send password reset email to ${user.email}`,
        emailError instanceof Error ? emailError.stack : String(emailError)
      );

      // Invalidate token since email failed
      await db.orm.public.Token.where({ id: tokendata.id })
        .updateAndCount({ valid: false });

      return {
        success: false,
        message: await this.i18n.translate('auths.FORGOT_PWD_EMAIL_NOT_SENT', {
          lang,
        }),
      };
    }

    this.logger.debug('[END] sendForgotPasswordEmail - SUCCESS');
    return {
      success: true,
      message: await this.i18n.translate('auths.FORGOT_PWD_EMAIL_SENT', {
        lang,
      }),
    };
  } catch (error) {
    this.logger.error(
      '❌ Error in sendForgotPasswordEmail',
      error instanceof Error ? error.stack : String(error)
    );
    return {
      success: false,
      message: await this.i18n.translate('auths.FORGOT_PWD_EMAIL_NOT_SENT', {
        lang,
      }),
    };
  }
}

  /**
   * Verify reset token validity
   */
  async verifyResetToken(
    token: string,
    lang = 'en',
  ): Promise<{ valid: boolean; userId?: string; message: string }> {
    try {
      const db = this.prisma.db;
      const tokenRecord = await db.orm.public.Token
        .where({ tokenId: token, type: TokenType.FORGOT, valid: true })
        .where((record) => record.expiration.gte(new Date()))
        .select('userId')
        .first();

      if (!tokenRecord) {
        return {
          valid: false,
          message: await this.i18n.translate('auths.FORGOT_PWD_BAD_TOKEN', {
            lang,
          }),
        };
      }

      return {
        valid: true,
        userId: tokenRecord.userId,
        message: 'Token valid',
      };
    } catch {
      return {
        valid: false,
        message: await this.i18n.translate('auths.FORGOT_PWD_ERROR', { lang }),
      };
    }
  }

  /**
   * Reset password using token
   */
  async resetPassword(
    token: string,
    newPassword: string,
    verifyPassword: string,
    lang = 'en',
  ): Promise<AuthResponse> {
    // Verify passwords match
    if (newPassword !== verifyPassword) {
      return {
        success: false,
        message: await this.i18n.translate('auths.FORGOT_PWD_BAD_PWD', {
          lang,
        }),
      };
    }

    // Verify token
    const tokenVerification = await this.verifyResetToken(token, lang);
    if (!tokenVerification.valid || !tokenVerification.userId) {
      return {
        success: false,
        message: tokenVerification.message,
      };
    }

    try {
      this.logger.debug(`🔐 Starting password reset for userId: ${tokenVerification.userId}`);

      // Get user email (UserSecret.userId references User.email, not User.id)
      const db = this.prisma.db;
      const user =
        (await db.orm.public.User.where({ id: tokenVerification.userId })
          .select('email', 'authVersion')
          .first()) ?? null;

      if (!user) {
        this.logger.error(`❌ User not found for userId: ${tokenVerification.userId}`);
        return {
          success: false,
          message: this.i18n.translate('ERRORS.USER_NOT_FOUND', { lang }),
        };
      }

      this.logger.debug(`📧 User email found: ${user.email}`);

      // Hash new password
      const hashedPassword = await this.hashingService.hash(newPassword);
      this.logger.debug(`✅ Password hashed successfully`);

      const consumed = await db.transaction(async (tx) => {
        const updated = await tx.orm.public.Token.where({
          tokenId: token,
          userId: tokenVerification.userId,
          type: TokenType.FORGOT,
          valid: true,
        }).where((row) => row.expiration.gte(new Date()))
          .updateAndCount({ valid: false });

        if (!updated) return false;

        await tx.execute(tx.raw.sql`
          INSERT INTO "public"."UserSecret" ("userId", "pwdHash")
          VALUES (${user.email}, ${hashedPassword})
          ON CONFLICT ("userId") DO UPDATE
          SET "pwdHash" = EXCLUDED."pwdHash", "updatedAt" = CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
        `.affectedCount().build());
        const changed = await tx.orm.public.User.where({
          id: tokenVerification.userId, email: user.email, authVersion: user.authVersion,
        }).updateAndCount({ authVersion: user.authVersion + 1 });
        if (!changed) throw new Error('Account changed during reset');
        return true;
      });

      if (!consumed) {
        return {
          success: false,
          message: await this.i18n.translate('auths.FORGOT_PWD_BAD_TOKEN', { lang }),
        };
      }

      return {
        success: true,
        message: await this.i18n.translate('auths.FORGOT_PWD_NEW_PWD_OK', {
          lang,
        }),
      };
    } catch (error) {
      this.logger.error(`❌ Error during password reset:`, error);
      return {
        success: false,
        message: await this.i18n.translate('auths.FORGOT_PWD_ERROR', { lang }),
      };
    }
  }

  /**
   * Change password for authenticated user
   */
  async changePassword(
    userId: string,
    oldPassword: string,
    newPassword: string,
    verifyPassword: string,
    lang = 'en',
  ): Promise<AuthResponse> {
    // Verify passwords match
    if (newPassword !== verifyPassword) {
      return {
        success: false,
        message: await this.i18n.translate('auths.CHANGE_PWD_ERROR', { lang }),
      };
    }

    try {
      console.log('🔍 changePassword - Received userId (User.id):', userId);

      // Get user email from User.id (UserSecret.userId references User.email)
      const db = this.prisma.db;
      const user =
        (await db.orm.public.User.where({ id: userId }).select('email', 'authVersion').first()) ?? null;

      console.log('🔍 changePassword - Found user:', user);

      if (!user) {
        console.log('❌ changePassword - User not found in User table with id:', userId);
        return {
          success: false,
          message: await this.i18n.translate('auths.USER_NOT_FOUND', { lang }),
        };
      }

      console.log('🔍 changePassword - Looking for UserSecret with userId (email):', user.email);

      // Get user with current password (using email as userId per schema)
      const userSecret =
        (await db.orm.public.UserSecret.where({ userId: user.email }).first()) ?? null;

      console.log('🔍 changePassword - Found userSecret:', userSecret ? 'Yes' : 'No');

      if (!userSecret) {
        console.log('❌ changePassword - UserSecret not found with userId (email):', user.email);
        return {
          success: false,
          message: await this.i18n.translate('auths.USER_NOT_FOUND', { lang }),
        };
      }

      // Verify current password
      if (!userSecret.pwdHash) {
        return {
          success: false,
          message: await this.i18n.translate('auths.CHANGE_PWD_ERROR', {
            lang,
          }),
        };
      }

      const isCurrentPasswordValid = await this.hashingService.compare(
        oldPassword,
        userSecret.pwdHash,
      );

      if (!isCurrentPasswordValid) {
        return {
          success: false,
          message: await this.i18n.translate('auths.CHANGE_PWD_ERROR', {
            lang,
          }),
        };
      }

      // Hash new password
      const hashedPassword = await this.hashingService.hash(newPassword);

      console.log('🔍 changePassword - Updating UserSecret with userId (email):', user.email);

      // Update password (using email as userId per schema)
      await db.transaction(async tx => {
        const updated = await tx.orm.public.UserSecret.where({ userId: user.email })
          .updateFirst({ pwdHash: hashedPassword });
        if (!updated) throw new Error('User secret not found');
        const changed = await tx.orm.public.User.where({
          id: userId, email: user.email, authVersion: user.authVersion,
        }).updateAndCount({ authVersion: user.authVersion + 1 });
        if (!changed) throw new Error('Account changed during password change');
      });

      console.log('✅ changePassword - Password updated successfully');

      return {
        success: true,
        message: await this.i18n.translate('auths.CHANGE_PWD_SUCCESS', {
          lang,
        }),
      };
    } catch (error) {
      console.error('❌ changePassword - Error:', error);
      return {
        success: false,
        message: await this.i18n.translate('auths.CHANGE_PWD_ERROR', { lang }),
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
