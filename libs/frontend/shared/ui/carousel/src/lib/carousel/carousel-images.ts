import { inject, resource } from '@angular/core';
import { ImageService, type SearchImagesDto } from '@fe/image-mgt';
import { AppStore } from '@fe/stores';

export function carouselImages(filters: () => SearchImagesDto, tags: () => string[], refresh: () => number) {
  const service = inject(ImageService);
  const store = inject(AppStore);
  return resource({
    params: () => ({
      filters: filters(),
      tags: tags(),
      refresh: refresh(),
      user: store.user(),
      token: store.authToken(),
    }),
    loader: async ({ params, abortSignal }) => {
      abortSignal.throwIfAborted();
      const request = { ...params.filters, isPublic: params.user ? undefined : true };
      try {
        return params.tags.length
          ? await service.getImagesByTags(params.tags, request)
          : await service.getImages(request);
      } catch (err) {
        if (err instanceof Error) throw err;
        const failure = err as { status?: number; message?: string; statusText?: string };
        const message =
          failure.status === 401
            ? 'Authentication required. Please log in to view images.'
            : failure.message || failure.statusText || 'HTTP Error ' + (failure.status ?? 'Unknown');
        throw new Error(message, { cause: err });
      }
    },
  });
}
