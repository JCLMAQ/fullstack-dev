import { PrismaClientService } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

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
      const fields = {
        name: fileName,
        storageName: `avatar_${userId}_${Date.now()}`,
        type: mimeType,
        data: base64Data,
        size: fileSize,
      };

      if (user.avatarFileId) {
        const avatar = await files.where({ id: user.avatarFileId }).update(fields);
        if (!avatar) throw new Error('Fichier avatar non trouvé');
        return avatar.id;
      }

      const avatar = await files.create({
        ...fields,
        filename: fields.storageName,
        originalName: fileName,
        mimeType,
        fileSize,
        ownerId: userId,
        orgId: user.orgId || 'default-org-id',
        published: true,
        isPublic: false,
        isDeleted: 0,
      });
      await users.update({ avatarFileId: avatar.id });
      return avatar.id;
    });
  }

  /**
   * Récupère l'avatar base64 d'un utilisateur
   */
  async getAvatarBase64(userId: string): Promise<string | null> {
    const db = await this.prisma.getPrisma8();
    const user = await db.orm.public.User.where({ id: userId }).include('avatarFile').first();

    return user?.avatarFile?.data || null;
  }

  /**
   * Supprime l'avatar d'un utilisateur
   */
  async deleteAvatar(userId: string): Promise<void> {
    const db = await this.prisma.getPrisma8();
    await db.transaction(async (tx) => {
      const users = tx.orm.public.User.where({ id: userId });
      const user = await users.forNoKeyUpdate().first();
      if (!user?.avatarFileId) return;

      await tx.orm.public.File.where({ id: user.avatarFileId })
        .updateAndCount({ isDeleted: 1, isDeletedDT: new Date() });
      await users.update({ avatarFileId: null });
    });
  }
}
