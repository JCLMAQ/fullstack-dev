import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { firstValueFrom } from 'rxjs';
import { UserStorageService } from '../user-storage/user-storage-service';

interface PhotoUpdate {
  success: boolean;
  message: string;
  photoUrl?: string;
}

@Injectable({ providedIn: 'root' })
export class UserProfileService {
  private readonly http = inject(HttpClient);
  private readonly userStorage = inject(UserStorageService);
  private readonly prefix = (
    inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api'
  ).replace(/^\/+|\/+$/g, '');

  async updateUserPhoto(photoUrl: string): Promise<PhotoUpdate> {
    const url =
      (this.prefix ? '/' + this.prefix : '') + '/authentication/update-photo';
    try {
      const response = await firstValueFrom(
        this.http.put<PhotoUpdate>(url, { photoUrl }),
      );
      if (response.success && response.photoUrl) {
        this.userStorage.updateUser({ photoUrl: response.photoUrl });
      }
      return response;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, message: `Failed to update photo: ${message}` };
    }
  }
}
