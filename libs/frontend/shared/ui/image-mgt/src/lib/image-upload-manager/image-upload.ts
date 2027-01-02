import { Injectable, inject, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { Image } from '@db/prisma';
import { ImageService } from '../services/image.service';

export interface FileData {
  file: File;
  preview: string;
  dimensions?: { width: number; height: number };
  uploading?: boolean;
  progress?: number;
}

@Injectable()
export class ImageUpload {
  private readonly imageService = inject(ImageService);
  private readonly snackBar = inject(MatSnackBar);
  readonly selectedFiles = signal<FileData[]>([]);
  readonly uploading = signal(false);
  readonly overallProgress = signal(0);
  processFiles(files: File[], maxSize: number, multiple: boolean) {
    const valid = files.filter(file=>file.type.startsWith('image/') && file.size <= maxSize);
    const ignored = files.length - valid.length;
    if (ignored) this.snackBar.open(`${ignored} fichier(s) ignoré(s) (type ou taille non valide)`, 'Fermer', {duration:3000});
    for (const file of valid) this.addFile(file,multiple);
  }
  private addFile(file: File, multiple: boolean): void {
    const reader = new FileReader();

    reader.onload = (e) => {
      const preview = e.target?.result as string;

      // Obtenir les dimensions de l'image
      const img = new Image();
      img.onload = () => {
        const fileData: FileData = {
          file,
          preview,
          dimensions: { width: img.width, height: img.height },
          uploading: false,
          progress: 0
        };

        const currentFiles = this.selectedFiles();
        if (!multiple && currentFiles.length > 0) {
          this.selectedFiles.set([fileData]);
        } else {
          this.selectedFiles.set([...currentFiles, fileData]);
        }
      };
      img.src = preview;
    };

    reader.readAsDataURL(file);
  }

  removeFile(fileName: string): void {
    const currentFiles = this.selectedFiles();
    const filteredFiles = currentFiles.filter(fileData => fileData.file.name !== fileName);
    this.selectedFiles.set(filteredFiles);
  }

  clearFiles(): void {
    this.selectedFiles.set([]);
    this.overallProgress.set(0);
  }


  async upload(formData: Record<string,string|boolean>, tags: string[], owner: string, report: (progress:number)=>void) {
    const files = this.selectedFiles();
    if (!files.length || this.uploading()) return [];
    this.uploading.set(true);
    const uploadedImages: Image[] = [];
    let completed = 0;
    try {
      for (const fileData of files) {
        // Marquer ce fichier comme en cours d'upload
        fileData.uploading = true;
        fileData.progress = 0;

        const metadata = {
          ...formData,
          filename: fileData.file.name,
          originalName: fileData.file.name,
          mimeType: fileData.file.type,
          fileSize: fileData.file.size,
          width: fileData.dimensions?.width,
          height: fileData.dimensions?.height,
          tags: tags.length > 0 ? tags : undefined,
          uploadedById: owner || 'anonymous'
        };

        try {
          const uploadedImage = await this.imageService.uploadFile(fileData.file, metadata);

          if (uploadedImage) {
            uploadedImages.push(uploadedImage);
            fileData.progress = 100;
          }

        } catch (error) {
          const failure = error as {error?:{message?:string};message?:string;status?:number};
          const reason = failure?.error?.message || failure?.message || failure?.status;
          this.snackBar.open(`Erreur upload ${fileData.file.name}${reason ? ': '+reason : ''}`, 'Fermer', {duration:5000});
        }
        const progress = (++completed / files.length) * 100;
        this.overallProgress.set(progress);
        report(progress);
      }
      return uploadedImages;
    } finally {
      this.uploading.set(false);
      this.overallProgress.set(0);
    }
  }
}
