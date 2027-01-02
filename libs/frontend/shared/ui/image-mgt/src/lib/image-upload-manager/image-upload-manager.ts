import { formatFileSize } from '../image-size';
import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { Image } from '@db/prisma';
import { TranslatePipe } from '@ngx-translate/core';
import { ImageUpload, type FileData } from './image-upload';

@Component({
  providers: [ImageUpload],
  selector: 'lib-image-upload-manager',
  imports: [
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatChipsModule,
    MatSlideToggleModule,
    MatProgressBarModule,
    DecimalPipe,
    TranslatePipe,
  ],
  templateUrl: './image-upload-manager.html',
  styleUrl: './image-upload-manager.scss',
})
export class ImageUploadManagerComponent {
  private fb = inject(FormBuilder);
  private snackBar = inject(MatSnackBar);
  private readonly queue = inject(ImageUpload);

  // Inputs
  multiple = input<boolean>(true);
  associationType = input<string>('');
  showAssociations = input<boolean>(false);
  acceptedTypes = input<string>('image/*');
  maxFileSize = input<number>(10 * 1024 * 1024); // 10MB
  uploadedById = input<string>('');

  // Outputs
  filesUploaded = output<Image[]>();
  uploadProgress = output<number>();
  cancelled = output<void>();

  // ViewChild
  fileInput = viewChild<ElementRef>('fileInput');

  // State
  readonly selectedFiles = this.queue.selectedFiles;
  readonly isDragOver = signal(false);
  readonly uploading = this.queue.uploading;
  readonly overallProgress = this.queue.overallProgress;
  tags = signal<string[]>([]);

  // Form
  metadataForm: FormGroup;

  constructor() {
    this.metadataForm = this.fb.group({
      altText: [''],
      description: [''],
      storageType: ['local', Validators.required],
      isPublic: [false],
      postId: [''],
      profileUserId: [''],
      orgId: [''],
    });
  }

  trackByFileName(index: number, fileData: FileData): string {
    return fileData.file.name;
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver.set(false);
  }

  onFileDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver.set(false);

    const files = Array.from(event.dataTransfer?.files || []);
    this.processFiles(files);
  }

  openFileDialog(): void {
    this.fileInput()?.nativeElement.click();
  }

  onFileSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    this.processFiles(files);
  }

  private processFiles(files: File[]) {
    this.queue.processFiles(files, this.maxFileSize(), this.multiple());
  }
  removeFile(name: string) {
    this.queue.removeFile(name);
  }
  clearFiles() {
    this.queue.clearFiles();
  }
  addTagFromInput(input: HTMLInputElement): void {
    const value = input.value?.trim();
    if (value) {
      const currentTags = this.tags();
      if (!currentTags.includes(value)) {
        this.tags.set([...currentTags, value]);
      }
      input.value = '';
    }
  }

  removeTag(tag: string): void {
    const currentTags = this.tags();
    const filteredTags = currentTags.filter((t) => t !== tag);
    this.tags.set(filteredTags);
  }

  async uploadFiles() {
    const images = await this.queue.upload(this.metadataForm.value, this.tags(), this.uploadedById(), (progress) =>
      this.uploadProgress.emit(progress),
    );
    if (!images.length) return;
    this.filesUploaded.emit(images);
    this.snackBar.open(`${images.length} image(s) uploadée(s) avec succès`, 'Fermer', { duration: 3000 });
    this.clearFiles();
    this.resetForm();
  }

  cancel(): void {
    this.clearFiles();
    this.resetForm();
    this.cancelled.emit();
  }

  private resetForm(): void {
    this.metadataForm.reset({
      storageType: 'local',
      isPublic: false,
    });
    this.tags.set([]);
  }

  readonly formatFileSize = formatFileSize;
}
