import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { IamAuth } from '@fe/auth';
import { AppStore } from '@fe/stores';
import { TranslatePipe } from '@ngx-translate/core';
import { UserAvatar } from '../user-avatar/user-avatar';

@Component({
  selector: 'lib-user-avatar-editor',
  imports: [
    UserAvatar,
    MatDialogModule,
    MatTabsModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslatePipe,
  ],
  templateUrl: './user-avatar-editor.html',
  styleUrl: './user-avatar-editor.scss',
})
export class UserAvatarEditor {
  private appStore = inject(AppStore);
  private authService = inject(IamAuth);
  snackbar = inject(MatSnackBar);
  dialogRef = inject(MatDialogRef<UserAvatarEditor>);

  selectedPhoto = signal<string>('');
  saving = signal<boolean>(false);
  selectedFile = signal<File | null>(null);
  isDragOver = signal<boolean>(false);

  // Validation des fichiers
  readonly MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
  readonly ALLOWED_TYPES = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
  ];

  // Liste d'emojis populaires pour les avatars
  availableEmojis = [
    '😀',
    '😃',
    '😄',
    '😁',
    '😆',
    '😅',
    '😂',
    '🤣',
    '😊',
    '😇',
    '🙂',
    '🙃',
    '😉',
    '😌',
    '😍',
    '🥰',
    '😘',
    '😗',
    '😙',
    '😚',
    '😋',
    '😛',
    '😝',
    '😜',
    '🤪',
    '🤨',
    '🧐',
    '🤓',
    '😎',
    '🤩',
    '🥳',
    '😏',
    '😒',
    '😞',
    '😔',
    '😟',
    '😕',
    '🙁',
    '☹️',
    '😣',
    '👶',
    '🧒',
    '👦',
    '👧',
    '🧑',
    '👱',
    '👨',
    '🧔',
    '👩',
    '🧓',
    '👴',
    '👵',
    '👮',
    '🕵️',
    '💂',
    '👷',
    '🤴',
    '👸',
    '👳',
    '👲',
    '🧕',
    '🤵',
    '👰',
    '🤰',
    '👼',
    '🎅',
    '🤶',
    '🦸',
    '🦹',
    '🧙',
    '🧚',
    '🧛',
    '🧜',
    '🧝',
    '🧞',
    '🧟',
    '🤖',
    '😺',
    '😸',
    '😹',
    '😻',
    '😼',
    '😽',
    '🙀',
    '😿',
    '😾',
    '🐶',
    '🐱',
    '🐭',
    '🐹',
    '🐰',
    '🦊',
    '🐻',
    '🐼',
    '🐨',
    '🐯',
    '🦁',
    '🐮',
    '🐷',
    '🐸',
  ];

  selectPhoto(photo: string) {
    this.selectedFile.set(null);
    this.selectedPhoto.set(photo);
  }

  // === MÉTHODES POUR L'UPLOAD DE FICHIERS ===

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(true);
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.handleFile(files[0]);
    }
  }

  onFileSelected(event: Event) {
    const target = event.target as HTMLInputElement;
    const files = target.files;
    if (files && files.length > 0) {
      this.handleFile(files[0]);
      target.value = '';
    }
  }

  private handleFile(file: File) {
    // Validation du type de fichier
    if (!this.ALLOWED_TYPES.includes(file.type)) {
      this.snackbar.open(
        'Type de fichier non supporté. Utilisez JPEG, PNG, GIF ou WebP.',
        'Fermer',
        {
          duration: 5000,
          verticalPosition: 'top',
        },
      );
      return;
    }

    // Validation de la taille
    if (file.size > this.MAX_FILE_SIZE) {
      this.snackbar.open(
        'Fichier trop volumineux. Maximum 5MB autorisé.',
        'Fermer',
        {
          duration: 5000,
          verticalPosition: 'top',
        },
      );
      return;
    }

    this.selectedFile.set(file);
    this.selectedPhoto.set('');
    const reader = new FileReader();
    reader.onload = () => {
      if (this.selectedFile() === file && typeof reader.result === 'string') {
        this.selectedPhoto.set(reader.result);
      }
    };
    reader.onerror = () => {
      if (this.selectedFile() !== file) return;
      this.selectedFile.set(null);
      this.snackbar.open('Impossible de lire cette image.', 'Fermer', {
        duration: 5000,
      });
    };
    reader.readAsDataURL(file);
  }

  clearSelectedFile(event: Event) {
    event.stopPropagation();
    this.selectedFile.set(null);
    this.selectedPhoto.set('');
  }

  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  async save() {
    const photo = this.selectedPhoto();
    if (!photo || this.saving()) return;

    this.saving.set(true);
    try {
      const result = await this.authService.updateUserPhoto(photo);
      if (result.success) {
        this.appStore.updateUserAvatar(result.photoUrl ?? photo);
        this.dialogRef.close(true);
      }
      this.snackbar.open(result.message, 'Fermer', {
        duration: result.success ? 3000 : 5000,
        verticalPosition: 'top',
      });
    } finally {
      this.saving.set(false);
    }
  }

  cancel() {
    this.dialogRef.close(false);
  }
}
