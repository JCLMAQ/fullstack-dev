import { mediaPage } from '@fe/shared';
import { formatFileSize } from '../image-size';

import { Component, effect, inject, input, signal, linkedSignal, resource } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { Image } from '@db/prisma';
import { TokenStorageService } from '@fe/auth';
import { TranslatePipe } from '@ngx-translate/core';
import { ImageGalleryComponent } from '../image-gallery/image-gallery';
import { ImageUploadManagerComponent } from '../image-upload-manager/image-upload-manager';
import { ImageService, SearchImagesDto } from '../services/image.service';

@Component({
  selector: 'lib-image-mgt',
  imports: [
    FormsModule,
    MatTabsModule,
    MatCardModule,
    MatToolbarModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    TranslatePipe,
    ImageGalleryComponent,
    ImageUploadManagerComponent,
  ],
  templateUrl: './image-mgt.html',
  styleUrl: './image-mgt.scss',
})
export class ImageMgt {
  private imageService = inject(ImageService);
  private snackBar = inject(MatSnackBar);
  private tokenStorage = inject(TokenStorageService);

  showAssociations = input<boolean>(false);
  associationType = input<string>('');
  uploadedById = input<string>('');
  showAdminTab = input<boolean>(false);

  private readonly filters = linkedSignal<string | null | undefined, { query?: string; params: SearchImagesDto }>({
    source: () => this.tokenStorage.authToken(),
    computation: () => ({ params: { take: 1000 } }),
  });
  private readonly result = resource({
    params: this.filters,
    loader: ({ params: { query, params } }) =>
      query ? this.imageService.searchImages(query, params) : this.imageService.getImages(params),
  });
  readonly images = linkedSignal<Image[]>(() => (this.result.hasValue() ? this.result.value() : []));
  readonly loading = this.result.isLoading;
  selectionMode = signal<boolean>(false);
  selectedImages = signal<Image[]>([]);
  activeTab = signal<number>(0);

  searchQuery = '';
  selectedMimeType = '';
  selectedVisibility: boolean | null = null;
  viewMode = 'gallery';

  readonly page = mediaPage(this.images, this.filters);

  constructor() {
    effect(() => {
      if (this.result.error()) this.snackBar.open('Erreur lors du chargement des images', 'Fermer', { duration: 3000 });
    });
  }

  onImageUpdated(updated: Image) {
    this.images.update((items) => items.map((item) => (item.id === updated.id ? updated : item)));
  }

  performSearch() {
    this.filters.set(
      this.searchQuery.trim()
        ? { query: this.searchQuery, params: this.selectedFilters() }
        : { params: { take: 1000 } },
    );
  }

  private selectedFilters() {
    return { mimeType: this.selectedMimeType || undefined, isPublic: this.selectedVisibility ?? undefined };
  }

  applyFilters() {
    this.filters.set({ params: { ...this.selectedFilters(), take: 1000, orderBy: 'createdAt' } });
  }

  refreshImages(): void {
    this.searchQuery = '';
    this.selectedMimeType = '';
    this.selectedVisibility = null;
    this.filters.set({ params: { take: 1000 } });
  }

  toggleSelectionMode(): void {
    this.selectionMode.set(!this.selectionMode());
    if (!this.selectionMode()) {
      this.selectedImages.set([]);
    }
  }

  onImageSelected(): void {
    // Action lors de la sélection d'une image (ex: ouvrir dans un viewer)
  }

  onImageDeleted(image: Image): void {
    const currentImages = this.images();
    const filteredImages = currentImages.filter((img) => img.id !== image.id);
    this.images.set(filteredImages);
  }

  onImagesDeleted(deletedImages: Image[]): void {
    const deletedIds = deletedImages.map((img) => img.id);
    const currentImages = this.images();
    const filteredImages = currentImages.filter((img) => !deletedIds.includes(img.id));
    this.images.set(filteredImages);
    this.selectedImages.set([]);
  }

  onSelectionChanged(selectedImages: Image[]): void {
    this.selectedImages.set(selectedImages);
  }

  onFilesUploaded(uploadedImages: Image[]): void {
    const currentImages = this.images();
    this.images.set([...uploadedImages, ...currentImages]);

    // Basculer vers l'onglet galerie pour voir les nouvelles images
    this.activeTab.set(0);
  }

  onUploadProgress(): void {
    // Gérer la progression d'upload si nécessaire
  }

  onUploadCancelled(): void {
    // Revenir à l'onglet galerie après annulation
    this.activeTab.set(0);
  }

  cleanupUnusedImages(): void {
    // TODO: Implémenter le nettoyage des images non utilisées
    this.snackBar.open('Fonctionnalité de nettoyage à implémenter', 'Fermer', { duration: 3000 });
  }

  findDuplicates(): void {
    // TODO: Implémenter la recherche de doublons
    this.snackBar.open('Recherche de doublons à implémenter', 'Fermer', { duration: 3000 });
  }

  exportImagesList(): void {
    // TODO: Implémenter l'export de la liste
    this.snackBar.open('Export à implémenter', 'Fermer', { duration: 3000 });
  }

  readonly formatFileSize = formatFileSize;
}
