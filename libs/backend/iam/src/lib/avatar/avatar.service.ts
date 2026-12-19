import { PrismaClientService } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

// File-backed avatars use the profile relation, independently of User.photoUrl.
function activeAvatar(userId: string) {
  return { ownerId: userId, profileUserId: userId, category: 'avatar', isDeleted: 0 };
}

@Injectable()
export class AvatarService {
  constructor(private prisma: PrismaClientService) {}

  /**
   * Sauvegarde un avatar en base64 pour un utilisateur
   */
  async saveAvatarBase64(userId: string, base64Data: string, fileName: string): Promise<string> {
    // Extraire les métadonnées du base64
    const matches = base64Data.match(/^data:([^;]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      throw new Error('Format base64 invalide');
    }

    const mimeType = matches[1];
    const actualBase64 = matches[2];
    const fileSize = Buffer.from(actualBase64, 'base64').length;

    const db = await this.prisma.getPrisma8();
    return db.transaction(async (tx) => {
      const users = tx.orm.public.User.where({ id: userId });
      const user = await users.forNoKeyUpdate().first();
      if (!user) throw new Error('Utilisateur non trouvé');

      const files = tx.orm.public.File;
      const current = await files.where(activeAvatar(userId)).select('id').first();
      const fields = {
        originalName: fileName,
        mimeType,
        fileSize,
        name: fileName,
        storageName: `avatar_${userId}_${Date.now()}`,
        type: mimeType,
        data: base64Data,
        size: fileSize,
      };

      if (current) {
        const avatar = await files.where({ id: current.id, ...activeAvatar(userId) }).updateFirst(fields);
        if (!avatar) throw new Error('Fichier avatar non trouvé');
        return avatar.id;
      }

      const avatar = await files.create({
        ...fields,
        filename: fields.storageName,
        ...activeAvatar(userId),
        published: true,
        isPublic: false,
      });
      return avatar.id;
    });
  }

  /**
   * Récupère l'avatar base64 d'un utilisateur
   */
  async getAvatarBase64(userId: string): Promise<string | null> {
    const db = await this.prisma.getPrisma8();
    const avatar = await db.orm.public.File.where(activeAvatar(userId)).select('data').first();
    return avatar?.data ?? null;
  }

  /**
   * Supprime l'avatar d'un utilisateur
   */
  async deleteAvatar(userId: string): Promise<void> {
    const db = await this.prisma.getPrisma8();
    await db.transaction(async (tx) => {
      const users = tx.orm.public.User.where({ id: userId });
      const user = await users.forNoKeyUpdate().first();
      if (!user) return;
      await tx.orm.public.File.where(activeAvatar(userId))
        .updateFirst({ isDeleted: 1, isDeletedDT: new Date() });
    });
  }
}
