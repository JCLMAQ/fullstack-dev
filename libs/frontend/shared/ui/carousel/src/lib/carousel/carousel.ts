import { carouselImages } from './carousel-images';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  linkedSignal,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import type { Image } from '@db/prisma';
import { ImageService, SearchImagesDto } from '@fe/image-mgt';
import { AppStore } from '@fe/stores';
import { TranslatePipe } from '@ngx-translate/core';

export interface ICarouselConfig {
  autoPlay?: boolean;
  autoPlayInterval?: number;
  showThumbnails?: boolean;
  showIndicators?: boolean;
  showControls?: boolean;
  loop?: boolean;
  aspectRatio?: string;
  maxImages?: number;
}

@Component({
  selector: 'lib-carousel',
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatCardModule,
    MatChipsModule,
    TranslatePipe,
  ],
  templateUrl: './carousel.html',
  styleUrl: './carousel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Carousel {
  private readonly imageService = inject(ImageService);

  private readonly appStore = inject(AppStore);

  // Inputs
  readonly config = input<ICarouselConfig>({
    autoPlay: false,
    autoPlayInterval: 5000,
    showThumbnails: true,
    showIndicators: true,
    showControls: true,
    loop: true,
    aspectRatio: '16/9',
    maxImages: 10,
  });

  readonly filterParams = input<SearchImagesDto>({
    isPublic: true,
    take: 10,
    orderBy: 'createdAt',
  });

  readonly tags = input<string[]>([]);
  readonly associationType = input<string | undefined>();
  readonly associatedId = input<string | undefined>();

  // Outputs
  readonly imageClick = output<Image>();
  readonly slideChange = output<number>();

  // State
  private readonly loadTrigger = signal(0);

  readonly imagesResource = carouselImages(
    () => {
      const filters = this.filterParams();
      return {
        ...filters,
        take: this.config().maxImages || 10,
        associationType: this.associationType() || filters.associationType,
        associatedId: this.associatedId() || filters.associatedId,
      };
    },
    this.tags,
    this.loadTrigger,
  );

  // Computed
  readonly images = computed(() => {
    if (!this.imagesResource.hasValue()) return [];

    const resourceImages = this.imagesResource.value();
    const isLoggedIn = !!this.appStore.user();

    // FILTRE DE SÉCURITÉ : Ne jamais afficher d'images privées si non connecté
    // Cela évite d'afficher temporairement les anciennes images privées pendant le rechargement
    if (!isLoggedIn) {
      return resourceImages.filter((img: Image) => img.isPublic === true);
    }

    return resourceImages;
  });
  readonly loading = computed(() => this.imagesResource.isLoading());
  readonly error = computed(() => {
    const err = this.imagesResource.error();
    return err ? err.message : null;
  });

  readonly currentImage = computed(() => this.images()[this.currentIndex()] ?? null);

  readonly hasImages = computed(() => this.images().length > 0);
  readonly hasPrevious = computed(() => this.currentIndex() > 0 || this.config().loop === true);
  readonly hasNext = computed(() => this.currentIndex() < this.images().length - 1 || !!this.config().loop);

  readonly currentIndex = linkedSignal({
    source: () => ({ count: this.images().length, user: this.appStore.user(), token: this.appStore.authToken() }),
    computation: (next, previous): number => {
      if (!previous || previous.source.user !== next.user || previous.source.token !== next.token) return 0;
      return previous.value < next.count ? previous.value : 0;
    },
  });
  readonly isPlaying = linkedSignal(() => !!this.config().autoPlay && this.hasImages() && !this.loading());

  constructor() {
    effect((cleanup) => {
      if (!this.isPlaying() || !this.config().autoPlay) return;
      const timer = setInterval(() => this.nextSlide(), this.config().autoPlayInterval || 5000);
      cleanup(() => clearInterval(timer));
    });
  }

  goToSlide(index: number): void {
    const imgs = this.images();
    if (index >= 0 && index < imgs.length) {
      this.currentIndex.set(index);
      this.slideChange.emit(index);
    }
  }

  nextSlide(): void {
    const next = this.currentIndex() + 1;
    this.goToSlide(this.config().loop && next >= this.images().length ? 0 : next);
  }

  previousSlide(): void {
    const prev = this.currentIndex() - 1;
    this.goToSlide(this.config().loop && prev < 0 ? this.images().length - 1 : prev);
  }

  toggleAutoPlay(): void {
    this.isPlaying.update((playing) => !playing);
  }

  onImageClick(image: Image): void {
    this.imageClick.emit(image);
  }

  getImageUrl(image: Image): string {
    return this.imageService.getFullImageUrl(image);
  }

  readonly currentImageUrl = computed(() => {
    const image = this.currentImage();
    return image ? this.getImageUrl(image) : '/assets/images/placeholder.png';
  });

  getThumbnailUrl(image: Image): string {
    return this.imageService.getFullImageUrl(image, true);
  }

  getImageAlt(image: Image): string {
    return image.altText || image.originalName || 'Image du carousel';
  }

  refresh(): void {
    this.loadTrigger.update((v) => v + 1);
  }

  onImageError(event: Event): void {
    // Une image ne peut pas être chargée
    const img = event.target as HTMLImageElement;
    console.warn('⚠️ Image loading error:', img.src);
  }
}
