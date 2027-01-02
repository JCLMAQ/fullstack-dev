import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { File } from '@db/prisma';
import { AppStore } from '@fe/stores';
import { FileService } from '../services/file.service';

@Injectable()
export class FileTransfers {
  private readonly fileService = inject(FileService);
  private readonly appStore = inject(AppStore);
  private readonly snackBar = inject(MatSnackBar);
  downloadFile(file: File): void {
    this.fileService.downloadFile(file.id).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = file.originalName;
        link.click();
        window.URL.revokeObjectURL(url);
      },
      error: (error) => {
        console.error('Erreur lors du téléchargement:', error);
        this.snackBar.open('Erreur lors du téléchargement', 'Fermer', { duration: 3000 });
      },
    });
  }

  upload(files: globalThis.File[], orgId: string, uploaded: (file: File) => void) {
    const ownerId = this.appStore.user()?.id;

    if (!ownerId) {
      this.snackBar.open('ownerId est requis pour l’upload de fichier', 'Fermer', { duration: 3000 });
      return;
    }
    files.forEach((file) => {
      const metadata = {
        filename: file.name,
        originalName: file.name,
        mimeType: file.type,
        fileSize: file.size,
        ownerId,
        ...(orgId ? { orgId } : {}),
        isPublic: false,
      };
      this.fileService.uploadFile(file, metadata).subscribe({
        next: (result) => {
          uploaded(result);
          this.snackBar.open(`Fichier ${file.name} uploadé avec succès`, 'Fermer', { duration: 3000 });
        },
        error: () => this.snackBar.open(`Erreur lors de l’upload de ${file.name}`, 'Fermer', { duration: 3000 }),
      });
    });
  }
}
