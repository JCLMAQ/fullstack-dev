import { inject, Injectable, linkedSignal, resource, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { Image } from '@db/prisma';
import { UserStorageService } from '@fe/auth';
import { ImageService } from '@fe/image-mgt';
import { TranslateService } from '@ngx-translate/core';

@Injectable()
export class CarouselLibrary {
  private readonly imageService = inject(ImageService);
  private readonly userStorage = inject(UserStorageService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly translate = inject(TranslateService);
  readonly uploadLoading = signal(false);
  private readonly library = resource({
    params: () => this.userStorage.user()?.id,
    loader: () => this.imageService.getImages({ take: 100, orderBy: 'createdAt' }),
  });
  readonly loading = this.library.isLoading;
  readonly images = linkedSignal<Image[]>(() => (this.library.hasValue() ? this.library.value() : []));
  reload() {
    this.library.reload();
  }

  async upload(input: HTMLInputElement): Promise<Image[]> {
    const user = this.userStorage.user();
    if (!input.files?.length) return [];
    if (!user) {
      this.notify('ERROR_NO_USER');
      return [];
    }
    this.uploadLoading.set(true);
    try {
      const images = await this.imageService.uploadMultipleFiles(input.files, {
        uploadedById: user.id,
        isPublic: true,
        tags: ['carousel'],
      });
      if (!images) throw new Error('Empty upload response');
      this.reload();
      this.notify('UPLOAD_SUCCESS', images.length);
      return images;
    } catch (error) {
      this.notify((error as { status?: number })?.status === 401 ? 'ERROR_UNAUTHORIZED' : 'ERROR_UPLOAD');
      return [];
    } finally {
      input.value = '';
      this.uploadLoading.set(false);
    }
  }

  private notify(key: string, count?: number) {
    this.snackBar.open(
      this.translate.instant('CAROUSEL_CONFIG.' + key, { count }),
      this.translate.instant('MESSAGES.CLOSE'),
      { duration: key.startsWith('ERROR') ? 5000 : 3000 },
    );
  }

  async changeTags(selected: Image[], removeOnly: boolean) {
    if (!selected.length) return false;
    try {
      await Promise.all(
        selected.map((image) => {
          const tags = (image.tags ?? []).filter((tag) => tag !== null);
          const next =
            removeOnly || tags.includes('carousel') ? tags.filter((tag) => tag !== 'carousel') : [...tags, 'carousel'];
          return this.imageService.updateImage(image.id, { tags: next });
        }),
      );
      const added = removeOnly ? 0 : selected.filter((img) => !img.tags?.includes('carousel')).length;
      this.notify(added ? 'CAROUSEL_TAG_ADDED' : 'CAROUSEL_TAG_REMOVED', added || selected.length);
      this.reload();
      return true;
    } catch {
      this.notify(removeOnly ? 'ERROR_REMOVING_TAG' : 'ERROR_TOGGLING_TAG');
      return false;
    }
  }
}
