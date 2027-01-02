import { formatFileSize } from '../image-size';
import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatChip, MatChipSet } from '@angular/material/chips';
import { MAT_DIALOG_DATA, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { Image } from '@db/prisma';
import { TranslatePipe } from '@ngx-translate/core';
import { ImageService } from '../services/image.service';

export interface ImageViewerData {
  image: Image;
  images?: Image[];
}

@Component({
  selector: 'lib-image-viewer',
  imports: [
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatIconButton,
    MatIcon,
    MatTooltip,
    MatProgressSpinner,
    MatChipSet,
    MatChip,
    DatePipe,
    TranslatePipe
  ],
  templateUrl: './image-viewer.html',
  styleUrl: './image-viewer.scss'
})
export class ImageViewerComponent {
  private dialogRef = inject(MatDialogRef<ImageViewerComponent>);
  private data = inject<ImageViewerData>(MAT_DIALOG_DATA);
  private snackBar = inject(MatSnackBar);
  private imageService = inject(ImageService);

  // State
  currentIndex = signal(0);
  isZoomed = signal(false);
  imageLoading = signal(true);

  // Data
  images = signal<Image[]>(this.data.images || [this.data.image]);

  // Computed
  currentImage = computed(() => this.images()[this.currentIndex()]);
  totalImages = computed(() => this.images().length);
  hasMultipleImages = computed(() => this.images().length > 1);

  constructor() {
    // Trouver l'index de l'image actuelle
    const initialIndex = this.images().findIndex(img => img.id === this.data.image.id);
    if (initialIndex !== -1) {
      this.currentIndex.set(initialIndex);
    }

    // Écouter les touches du clavier
    this.setupKeyboardNavigation();
  }

  private setupKeyboardNavigation(): void {
    const handleKeyPress = (event: KeyboardEvent) => {
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          this.previousImage();
          break;
        case 'ArrowRight':
          event.preventDefault();
          this.nextImage();
          break;
        case 'Escape':
          event.preventDefault();
          this.dialogRef.close();
          break;
        case 'Delete':
          event.preventDefault();
          this.deleteImage();
          break;
        case ' ':
          event.preventDefault();
          this.toggleZoom();
          break;
      }
    };

    document.addEventListener('keydown', handleKeyPress);

    // Nettoyage lors de la fermeture
    this.dialogRef.afterClosed().subscribe(() => {
      document.removeEventListener('keydown', handleKeyPress);
    });
  }

  previousImage(): void {
    if (this.currentIndex() > 0) {
      this.currentIndex.update(i => i - 1);
      this.imageLoading.set(true);
      this.isZoomed.set(false);
    }
  }

  nextImage(): void {
    if (this.currentIndex() < this.totalImages() - 1) {
      this.currentIndex.update(i => i + 1);
      this.imageLoading.set(true);
      this.isZoomed.set(false);
    }
  }

  toggleZoom(): void {
    this.isZoomed.set(!this.isZoomed());
  }

  getImageUrl(image: Image): string {
    return this.imageService.getFullImageUrl(image);
  }

  downloadImage(): void {
    const image = this.currentImage();
    const imageUrl = this.getImageUrl(image);
    if (imageUrl) {
      const link = document.createElement('a');
      link.href = imageUrl;
      link.download = image.originalName;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      this.snackBar.open('Téléchargement démarré', 'Fermer', { duration: 2000 });
    }
  }

  copyImageUrl(): void {
    const image = this.currentImage();
    const imageUrl = this.getImageUrl(image);
    if (imageUrl) {
      navigator.clipboard.writeText(imageUrl).then(() => {
        this.snackBar.open('URL copiée dans le presse-papiers', 'Fermer', { duration: 2000 });
      }).catch(() => {
        this.snackBar.open('Erreur lors de la copie', 'Fermer', { duration: 2000 });
      });
    }
  }

  deleteImage(): void {
    if (confirm(`Voulez-vous vraiment supprimer "${this.currentImage().originalName}" ?`)) {
      this.dialogRef.close({
        action: 'delete',
        image: this.currentImage()
      });
    }
  }

  closeDialog(): void {
    this.dialogRef.close();
  }

  onImageLoad(): void {
    this.imageLoading.set(false);
  }

  onImageError(event: Event): void {
    this.imageLoading.set(false);
    const imgElement = event.target as HTMLImageElement;
    imgElement.src = '/assets/images/placeholder.png';
  }

  readonly formatFileSize = formatFileSize;

  formatDate(date: Date | string): string {
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(dateObj);
  }
}
