import { inject, Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { Image } from '@db/prisma';
import { ImageService } from '../services/image.service';

@Injectable()
export class GalleryActions {
  private readonly imageService = inject(ImageService);
  private readonly snackBar = inject(MatSnackBar);

  downloadSelected(images: Image[]) {
    if (!images.length) {
      this.snackBar.open('Aucune image sélectionnée', 'Fermer', { duration: 2000 });
      return;
    }
    images.forEach((image, index) => setTimeout(() => this.downloadImage(image), index * 100));
    this.snackBar.open(`Téléchargement de ${images.length} image(s) en cours...`, 'Fermer', { duration: 3000 });
  }
  downloadImage(image: Image): void {
    const imageUrl = this.imageService.getFullImageUrl(image);
    if (imageUrl) {
      const link = document.createElement('a');
      link.href = imageUrl;
      link.download = image.originalName;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }

  copyImageUrl(image: Image): void {
    const imageUrl = this.imageService.getFullImageUrl(image);
    if (imageUrl) {
      navigator.clipboard.writeText(imageUrl).then(() => {
        this.snackBar.open('URL copiée dans le presse-papiers', 'Fermer', { duration: 2000 });
      });
    }
  }

  async remove(images: Image[], bulk: boolean) {
    if (!images.length) return false;
    const label = bulk ? images.length + ' image(s)' : '"' + images[0].originalName + '"';
    if (!confirm(`Voulez-vous supprimer définitivement ${label} (fichiers inclus) ?`)) return false;
    try {
      if (bulk)
        await this.imageService.bulkDeleteImages(
          images.map((img) => img.id),
          false,
        );
      else await this.imageService.deleteImage(images[0].id, false);
      this.snackBar.open('Suppression définitive effectuée', 'Fermer', { duration: 2000 });
      return true;
    } catch {
      this.snackBar.open('Erreur lors de la suppression', 'Fermer', { duration: 3000 });
      return false;
    }
  }

  async updateImage(image: Image, updates: { tags?: string[]; isPublic?: boolean }) {
    try {
      const updated = await this.imageService.updateImage(image.id, updates);
      this.snackBar.open('Image mise à jour avec succès', 'Fermer', { duration: 2000 });
      return updated;
    } catch (error) {
      const failure = error as { error?: { message?: string }; message?: string };
      this.snackBar.open('Erreur: ' + (failure?.error?.message || failure?.message || 'Erreur inconnue'), 'Fermer', {
        duration: 5000,
      });
      return null;
    }
  }
}
