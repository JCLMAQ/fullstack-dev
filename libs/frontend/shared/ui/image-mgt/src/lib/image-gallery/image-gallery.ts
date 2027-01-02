import { formatFileSize } from '../image-size';
import { GalleryActions } from './gallery-actions';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Image } from '@db/prisma';
import { TranslatePipe } from '@ngx-translate/core';
import { ImageTagEditorComponent } from '../image-tag-editor/image-tag-editor';
import { ImageViewerComponent } from '../image-viewer/image-viewer';
import { ImageService } from '../services/image.service';

@Component({
  providers: [GalleryActions],
  selector: 'lib-image-gallery',
  imports: [
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatChipsModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatProgressBarModule,
    MatDividerModule,
    TranslatePipe,
  ],
  templateUrl: './image-gallery.html',
  styleUrl: './image-gallery.scss',
})
export class ImageGalleryComponent {
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);
  private imageService = inject(ImageService);

  // Inputs
  images = input<Image[]>([]);
  imagesSignal = linkedSignal(this.images);
  selectionMode = input<boolean>(false);
  showActions = input<boolean>(true);
  loading = input<boolean>(false);

  // Outputs
  imageSelected = output<Image>();
  imageDeleted = output<Image>();
  imagesDeleted = output<Image[]>();
  selectionChanged = output<Image[]>();
  imageUpdated = output<Image>();

  // State
  selectedImages = signal<Image[]>([]);

  // Computed
  selectedImageIds = computed(() => this.selectedImages().map((img) => img.id));

  getImageUrl(image: Image): string {
    return this.imageService.getFullImageUrl(image);
  }

  hasSelectedImages(): boolean {
    return this.selectedImages().length > 0;
  }

  getSelectedCount(): number {
    return this.selectedImages().length;
  }

  isSelected(imageId: string): boolean {
    return this.selectedImageIds().includes(imageId);
  }

  onImageClick(image: Image): void {
    if (this.selectionMode()) {
      this.toggleSelection(image);
    } else {
      this.viewImage(image);
    }
  }

  toggleSelection(image: Image): void {
    const currentSelection = this.selectedImages();
    const isCurrentlySelected = this.isSelected(image.id);

    if (isCurrentlySelected) {
      const newSelection = currentSelection.filter((img) => img.id !== image.id);
      this.selectedImages.set(newSelection);
    } else {
      this.selectedImages.set([...currentSelection, image]);
    }

    this.selectionChanged.emit(this.selectedImages());
  }

  selectAll(): void {
    this.selectedImages.set([...this.imagesSignal()]);
    this.selectionChanged.emit(this.selectedImages());
  }

  clearSelection(): void {
    this.selectedImages.set([]);
    this.selectionChanged.emit([]);
  }

  readonly actions = inject(GalleryActions);
  viewImage(image: Image, event?: Event): void {
    event?.stopPropagation();

    const dialogRef = this.dialog.open(ImageViewerComponent, {
      data: {
        image,
        images: this.imagesSignal(),
      },
      maxWidth: '90vw',
      maxHeight: '90vh',
      panelClass: 'image-viewer-dialog',
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result?.action === 'delete') {
        this.deleteImage(result.image);
      }
    });
  }

  editImage(): void {
    // TODO: Ouvrir le dialogue d'édition
    this.snackBar.open("Fonctionnalité d'édition à implémenter", 'Fermer', { duration: 3000 });
  }

  async deleteImage(image: Image) {
    if (await this.actions.remove([image], false)) this.imageDeleted.emit(image);
  }

  async deleteSelected() {
    const selected = this.selectedImages();
    if (await this.actions.remove(selected, true)) {
      this.imagesDeleted.emit(selected);
      this.clearSelection();
    }
  }
  onImageError(event: Event): void {
    const imgElement = event.target as HTMLImageElement;
    imgElement.src = '/assets/images/placeholder.png';
  }

  readonly formatFileSize = formatFileSize;

  openTagEditor(image: Image, event: Event): void {
    event.stopPropagation();

    const dialogRef = this.dialog.open(ImageTagEditorComponent, {
      data: { image },
      width: '500px',
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.updateImage(image, result);
      }
    });
  }

  toggleCarouselTag(image: Image, event: Event): void {
    event.stopPropagation();
    const tags = (image.tags ?? []).filter((tag) => tag !== null);
    const hasCarouselTag = tags.includes('carousel');

    const updatedTags = hasCarouselTag ? tags.filter((t) => t !== 'carousel') : [...tags, 'carousel'];

    this.updateImage(image, { tags: updatedTags });
  }

  togglePublicStatus(image: Image, event: Event): void {
    event.stopPropagation();
    this.updateImage(image, { isPublic: !image.isPublic });
  }

  hasCarouselTag(image: Image): boolean {
    return image.tags?.includes('carousel') ?? false;
  }

  private async updateImage(image: Image, updates: { tags?: string[]; isPublic?: boolean }) {
    const updated = await this.actions.updateImage(image, updates);
    if (updated) this.imageUpdated.emit(updated);
  }
}
