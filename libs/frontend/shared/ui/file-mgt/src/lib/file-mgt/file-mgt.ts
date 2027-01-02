import { mediaPage } from '@fe/shared';
import { CommonModule } from '@angular/common';
import { Component, inject, input, signal, linkedSignal, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import type { File } from '@db/prisma';
import { FileTransfers } from './file-transfers';
import { rxResource } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { FileService, SearchFilesDto } from '../services/file.service';

@Component({
  providers: [FileTransfers],
  selector: 'lib-file-mgt',
  imports: [
    CommonModule,
    FormsModule,
    MatTabsModule,
    MatCardModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatCheckboxModule,
    MatMenuModule,
    MatDividerModule,
    TranslatePipe],
  templateUrl: './file-mgt.html',
  styleUrl: './file-mgt.scss',
})
export class FileMgt {

  protected fileService = inject(FileService);
  private snackBar = inject(MatSnackBar);
  readonly transfers = inject(FileTransfers);

  showAssociations = input<boolean>(false);
  associationType = input<string>('');
  uploadedById = input<string>('');
  orgId = input<string>('');
  showAdminTab = input<boolean>(false);

  private readonly request = signal<{query?:string; params: SearchFilesDto}>({params:{take:1000,orderBy:'createdAt'}});
  private readonly result = rxResource({
    params: this.request,
    stream: ({params: {query,params}}) =>
      query ? this.fileService.searchFiles(query,params) : this.fileService.getFiles(params),
  });
  readonly files = linkedSignal<File[]>(() => this.result.hasValue() ? this.result.value() : []);
  readonly loading = this.result.isLoading;
  selectionMode = signal<boolean>(false);
  selectedFiles = signal<File[]>([]);
  activeTab = signal<number>(0);

  searchQuery = '';
  selectedMimeType = '';
  selectedVisibility: boolean | null = null;
  viewMode = 'gallery';

  readonly page = mediaPage(this.files, this.request);

  constructor() {
    effect(() => {
      if (this.result.error()) this.snackBar.open('Erreur lors du chargement des fichiers', 'Fermer', {duration:3000});
    });
  }
  private selectedFilters() {
    return {mimeType:this.selectedMimeType || undefined, isPublic:this.selectedVisibility ?? undefined};
  }
  performSearch() {
    this.request.set(this.searchQuery.trim() ? {query:this.searchQuery,params:this.selectedFilters()} : {params:{take:1000,orderBy:'createdAt'}});
  }
  applyFilters() {
    this.request.set({params:{...this.selectedFilters(),take:1000,orderBy:'createdAt'}});
  }
  refreshFiles(): void {
    this.searchQuery = '';
    this.selectedMimeType = '';
    this.selectedVisibility = null;
    this.request.set({params:{take:1000,orderBy:'createdAt'}});
  }

  toggleSelectionMode(): void {
    this.selectionMode.set(!this.selectionMode());
    if (!this.selectionMode()) {
      this.selectedFiles.set([]);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.processFiles(Array.from(input.files));
    }
  }

  onFileDeleted(file: File): void {
    const currentFiles = this.files();
    const filteredFiles = currentFiles.filter(f => f.id !== file.id);
    this.files.set(filteredFiles);
  }


  onFilesUploaded(uploadedFiles: File[]): void {
    const currentFiles = this.files();
    this.files.set([...uploadedFiles, ...currentFiles]);

    // Basculer vers l'onglet galerie pour voir les nouveaux fichiers
    this.activeTab.set(0);
  }

  cleanupUnusedFiles(): void {
    // TODO: Implémenter le nettoyage des fichiers non utilisés
    this.snackBar.open('Fonctionnalité de nettoyage à implémenter', 'Fermer', { duration: 3000 });
  }

  findDuplicates(): void {
    // TODO: Implémenter la recherche de doublons
    this.snackBar.open('Recherche de doublons à implémenter', 'Fermer', { duration: 3000 });
  }

  exportFilesList(): void {
    // TODO: Implémenter l'export de la liste
    this.snackBar.open('Export à implémenter', 'Fermer', { duration: 3000 });
  }

  formatFileSize(bytes: number): string {
    return this.fileService.formatFileSize(bytes);
  }


  toggleFileSelection(file: File) {
    this.selectedFiles.update(selected => selected.some(item=>item.id===file.id)
      ? selected.filter(item=>item.id!==file.id) : [...selected,file]);
  }
  editFile(file: File): void {
    // TODO: Implémenter l'édition des métadonnées du fichier
    console.log('Édition du fichier:', file);
    this.snackBar.open('Édition à implémenter', 'Fermer', { duration: 3000 });
  }

  deleteFile(file: File): void {
    if (confirm('Êtes-vous sûr de vouloir supprimer ce fichier ?')) {
      this.fileService.deleteFile(file.id).subscribe({
        next: () => {
          this.onFileDeleted(file);
          this.snackBar.open('Fichier supprimé avec succès', 'Fermer', { duration: 3000 });
        },
        error: (error) => {
          console.error('Erreur lors de la suppression:', error);
          this.snackBar.open('Erreur lors de la suppression', 'Fermer', { duration: 3000 });
        }
      });
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).classList.add('drag-over');
  }

  onFileDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).classList.remove('drag-over');

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.processFiles(Array.from(files));
    }
  }

  private processFiles(files: globalThis.File[]) {
    this.transfers.upload(files,this.orgId(),file=>this.onFilesUploaded([file]));
  }
}
