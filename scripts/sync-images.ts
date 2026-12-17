#!/usr/bin/env ts-node
/**
 * Script pour synchroniser les images du dossier uploads/images avec la base de données
 * Usage: pnpm run sync-images
 */

import { or } from '@prisma/orm-postgres/orm-client';
import * as fs from 'fs';
import * as path from 'path';
import { createPrisma8Client } from '../libs/prisma/src/lib/prisma8-client';

interface ImageMetadata {
  filename: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  width?: number;
  height?: number;
  storageType: string;
  storagePath: string;
  storageUrl: string;
  isPublic: boolean;
}

function getMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  const mimeTypes: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.bmp': 'image/bmp'
  };
  return mimeTypes[ext] || 'application/octet-stream';
}

async function syncImages({ Image, User }: Awaited<ReturnType<typeof createPrisma8Client>>['orm']['public']): Promise<void> {
  const uploadsDir = path.join(process.cwd(), 'uploads', 'images');

  console.log('🔍 Vérification du répertoire:', uploadsDir);

  if (!fs.existsSync(uploadsDir)) {
    console.error('❌ Le répertoire uploads/images n\'existe pas');
    return;
  }

  const files = fs.readdirSync(uploadsDir);
  console.log(`📁 ${files.length} fichier(s) trouvé(s)`);

  let synced = 0;
  let skipped = 0;
  let errors = 0;

  for (const filename of files) {
    const filePath = path.join(uploadsDir, filename);
    const stats = fs.statSync(filePath);

    if (!stats.isFile()) {
      console.log(`⏭️  Ignoré (pas un fichier): ${filename}`);
      skipped++;
      continue;
    }

    try {
      // Vérifier si l'image existe déjà dans la base de données
      const existingImage = await Image.where({ filename }).first();

      if (existingImage) {
        console.log(`⏭️  Déjà en base: ${filename}`);
        skipped++;
        continue;
      }

      // Obtenir les métadonnées de l'image
      const mimeType = getMimeType(filename);

      // Créer l'entrée dans la base de données
      const imageData: ImageMetadata = {
        filename,
        originalName: filename,
        mimeType,
        fileSize: stats.size,
        storageType: 'local',
        storagePath: `/uploads/images/${filename}`,
        storageUrl: `/uploads/images/${filename}`,
        isPublic: true
      };

      // Chercher un utilisateur système ou le premier utilisateur disponible
      const systemUser = await User.where(({ email }) =>
        or(email.like('%system%'), email.like('%admin%'))
      ).first();

      const firstUser = systemUser ?? await User.first();

      if (!firstUser) {
        console.error('❌ Aucun utilisateur trouvé dans la base de données');
        console.log('💡 Créez au moins un utilisateur avant de synchroniser les images');
        return;
      }

      await Image.create({ ...imageData, tags: [], uploadedById: firstUser.id });

      console.log(`✅ Synchronisé: ${filename} (${(stats.size / 1024).toFixed(2)} KB)`);
      synced++;

    } catch (error) {
      console.error(`❌ Erreur pour ${filename}:`, error instanceof Error ? error.message : error);
      errors++;
    }
  }

  console.log('\n📊 Résumé:');
  console.log(`  ✅ Synchronisées: ${synced}`);
  console.log(`  ⏭️  Ignorées: ${skipped}`);
  console.log(`  ❌ Erreurs: ${errors}`);
}

async function main(): Promise<void> {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) throw new Error("DATABASE_URL n'est pas définie");

  const db = await createPrisma8Client(connectionString);
  try {
    await syncImages(db.orm.public);
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error('❌ Erreur fatale:', error);
  process.exitCode = 1;
});
