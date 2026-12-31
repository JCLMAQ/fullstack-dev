import { PrismaClientService } from '@db/prisma-client';
import { ThemePreferencesDto } from '../dto/theme-preferences.dto';
import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { AuthResponse, UserProfile, UserProfileResponse } from '../dto/account-validation.dto/account-validation.dto';

@Injectable()
export class UserProfileService {
  constructor(
    private readonly prisma: PrismaClientService,
    private readonly i18n: I18nService
  ) {}

  async getTheme(userId: string) {
    const user = await this.prisma.db.orm.public.User.where({ id: userId })
      .select('preference').first();
    if (!user) throw new NotFoundException();
    const prefs = user.preference;
    return { theme: prefs && typeof prefs === 'object' && 'theme' in prefs ? prefs['theme'] : null };
  }

  async saveTheme(userId: string, theme: ThemePreferencesDto): Promise<void> {
    const db = this.prisma.db;
    // Merge atomically so concurrent updates to other preferences are preserved.
    const { affectedRows } = await db.execute(db.raw.sql`
      UPDATE "public"."User"
      SET "preference" = jsonb_set(
        COALESCE(NULLIF("preference"::jsonb, 'null'::jsonb), '{}'::jsonb),
        '{theme}', ${JSON.stringify(theme)}::jsonb
      ), "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = ${userId}
        AND ("preference" IS NULL OR jsonb_typeof("preference"::jsonb) IN ('object', 'null'))
    `.affectedCount().build());
    if (!affectedRows) throw new ConflictException('Unable to update user preferences');
  }

  /**
   * Get user profile by email
   */
  async getUserByEmail(email: string, lang = 'en'): Promise<UserProfileResponse | AuthResponse> {
    try {
      const db = this.prisma.db;
      const user =
        (await db.orm.public.User.where({ email: email.toLowerCase() })
          .select('email', 'lastName', 'firstName', 'nickName', 'title', 'Gender',
            'Roles', 'photoUrl', 'isDeleted', 'isDeletedDT')
          .include('Language', language => language.select('code'))
          .first()) ?? null;

      if (!user) {
        return {
          success: false,
          message: await this.i18n.translate('auths.EMAIL_NOT_FOUND', { lang })
        };
      }

      // Check if user is deleted
      if (user.isDeleted || user.isDeletedDT) {
        return {
          success: false,
          message: await this.i18n.translate('auths.USER_DELETED', { lang })
        };
      }

      const userProfile: UserProfile = {
        email: user.email,
        lastName: user.lastName || undefined,
        firstName: user.firstName || undefined,
        nickName: user.nickName || undefined,
        title: user.title || undefined,
        Gender: user.Gender || undefined,
        Role: user.Roles ? user.Roles.filter((role) => role !== null) : undefined,
        Language: user.Language?.code || undefined,
        photoUrl: user.photoUrl || undefined
      };

      const fullName = this.generateFullName(user.firstName, user.lastName);

      return {
        user: userProfile,
        fullName
      };
    } catch {
      return {
        success: false,
        message: await this.i18n.translate('auths.USER_NOT_FOUND', { lang })
      };
    }
  }

  /**
   * Check if user credentials exist (simplified check)
   */
  async checkUserCredentials(email: string, lang = 'en'): Promise<UserProfileResponse | AuthResponse> {
    return this.getUserByEmail(email, lang);
  }

  /**
   * Generate full name from first and last name
   */
  public generateFullName(firstName?: string | null, lastName?: string | null): string | null {
    if (!firstName && !lastName) return null;

    const parts = [];
    if (firstName) parts.push(firstName);
    if (lastName) parts.push(lastName);

    return parts.join(' ');
  }

  /**
   * Update user photo/avatar
   */
  async updateUserPhoto(userId: string, photoUrl: string, lang = 'en'): Promise<AuthResponse & { photoUrl?: string }> {
    try {
      const db = this.prisma.db;
      const updatedUser = await db.orm.public.User.where({ id: userId })
        .select('photoUrl')
        .updateFirst({ photoUrl });
      if (!updatedUser) throw new Error('User not found');

      return {
        success: true,
        message: await this.i18n.translate('auths.PHOTO_UPDATED_SUCCESS', { lang }),
        photoUrl: updatedUser.photoUrl || undefined
      };
    } catch (error) {
      console.error('Error updating user photo:', error);
      return {
        success: false,
        message: await this.i18n.translate('auths.PHOTO_UPDATE_FAILED', { lang })
      };
    }
  }

  /**
   * Check if user is still active (not deleted or suspended)
   */
  async isUserActive(email: string): Promise<boolean> {
    try {
      const db = this.prisma.db;
      const user =
        (await db.orm.public.User.where({ email: email.toLowerCase() }).first()) ?? null;

      if (!user) return false;

      return !user.isDeleted && !user.isDeletedDT && !user.isSuspended;
    } catch {
      return false;
    }
  }
}
