import { Component, computed, linkedSignal, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import type { Image } from '@db/prisma';
import { CarouselLibrary } from './carousel-library';
import { ImageService } from '@fe/image-mgt';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

@Component({
  providers: [CarouselLibrary],
  selector: 'lib-carousel-config',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    MatSnackBarModule,
    TranslatePipe],
  templateUrl: './carousel-config.html',
  styleUrl: './carousel-config.scss'
})
export class CarouselConfig {
  private readonly imageService = inject(ImageService);
  private readonly library = inject(CarouselLibrary);
  private readonly snackBar = inject(MatSnackBar);
  private readonly translate = inject(TranslateService);

  // ViewChild pour l'input file
  readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  // Inputs
  readonly initialImages = input<Image[]>([]);

  // Outputs
  readonly save = output<Image[]>();
  readonly closed = output<void>();

  // State - Utilisation de resource pour charger les images
  readonly showAllImages = signal(false);
  readonly selectedImages = linkedSignal(() => [...this.initialImages()]);
  readonly uploadLoading = this.library.uploadLoading;
  readonly allImages = this.library.images;
  readonly loading = this.library.loading;

  // Computed
  readonly availableImages = computed(() => {
    const all = this.allImages();
    const showAll = this.showAllImages();

    if (showAll) {
      return all;
    } else {
      return all.filter(img => img.tags?.includes('carousel'));
    }
  });

  readonly selectedImageIds = computed(() =>
    this.selectedImages().map((img) => img.id)
  );


  // Signal computed pour les URLs d'images (clé = image.id)
  readonly imageUrls = computed(() => {
    const all = [...this.allImages(), ...this.selectedImages()];
    const uniqueImages = new Map<string, Image>();
    for (const img of all) {
      if (img && img.id && !uniqueImages.has(img.id)) {
        uniqueImages.set(img.id, img);
      }
    }
    const urls: Record<string, string> = {};
    for (const [id, img] of uniqueImages.entries()) {
      urls[id] = this.imageService.getFullImageUrl(img, true);
    }
    return urls;
  });

  isSelected(imageId: string): boolean {
    return this.selectedImageIds().includes(imageId);
  }

  toggleImageSelection(image: Image): void {
    const currentSelection = this.selectedImages();
    const isCurrentlySelected = this.isSelected(image.id);

    if (isCurrentlySelected) {
      this.selectedImages.set(
        currentSelection.filter((img) => img.id !== image.id)
      );
    } else {
      this.selectedImages.set([...currentSelection, image]);
    }
  }

  toggleSelectAll(): void {
    const hasSelection = this.selectedImages().length > 0;

    if (hasSelection) {
      this.selectedImages.set([]);
      this.snackBar.open(
        this.translate.instant('CAROUSEL_CONFIG.ALL_DESELECTED'),
        this.translate.instant('MESSAGES.CLOSE'),
        { duration: 2000 }
      );
    } else {
      const available = this.availableImages();
      this.selectedImages.set([...available]);
      this.snackBar.open(
        this.translate.instant('CAROUSEL_CONFIG.ALL_SELECTED'),
        this.translate.instant('MESSAGES.CLOSE'),
        { duration: 2000 }
      );
    }
  }

  async removeCarouselTagFromSelected() {
    if (await this.library.changeTags(this.selectedImages(),true)) this.selectedImages.set([]);
  }
  async toggleCarouselTagForSelected() {
    if (await this.library.changeTags(this.selectedImages(),false)) this.selectedImages.set([]);
  }

  toggleLibraryMode(): void {
    this.showAllImages.update(v => !v);
    this.selectedImages.set([]);
  }

  removeFromSelection(image: Image): void {
    const currentSelection = this.selectedImages();
    this.selectedImages.set(currentSelection.filter((img) => img.id !== image.id));

    this.snackBar.open(
      this.translate.instant('CAROUSEL_CONFIG.IMAGE_REMOVED'),
      this.translate.instant('MESSAGES.CLOSE'),
      { duration: 2000 }
    );
  }

  onUploadImages(): void {
    const input = this.fileInput()?.nativeElement;
    if (input) {
      input.click();
    }
  }

  async onFileSelected(event: Event) {
    const images = await this.library.upload(event.target as HTMLInputElement);
    if (images.length) this.selectedImages.update(current => [...current,...images]);
  }

  togglePublicStatus(image: Image, event: Event): void {
    event.stopPropagation();

    this.imageService.updateImage(image.id, { isPublic: !image.isPublic })
      .then((updatedImage: Image) => {
        // Mettre à jour l'image dans le signal allImages
        this.allImages.update(images =>
          images.map(img =>
            img.id === updatedImage.id ? { ...img, isPublic: updatedImage.isPublic } : img
          )
        );
        // Mettre à jour aussi dans selectedImages si présent
        this.selectedImages.update(images =>
          images.map(img =>
            img.id === updatedImage.id ? { ...img, isPublic: updatedImage.isPublic } : img
          )
        );
        this.snackBar.open(
          updatedImage.isPublic
            ? 'Image rendue publique'
            : 'Image rendue privée',
          this.translate.instant('MESSAGES.CLOSE'),
          { duration: 2000 }
        );
      })
      .catch((error: unknown) => {
        console.error('Erreur lors de la mise à jour du statut:', error);
        this.snackBar.open(
          'Erreur lors de la mise à jour',
          this.translate.instant('MESSAGES.CLOSE'),
          { duration: 3000 }
        );
      });
  }
}
