import { PostEditor } from './post-editor';
import { PostDetailApi } from './post-detail-api';
import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialogModule } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { PostWithRelations } from '@db/prisma';
import { ConfirmDialogService } from '@fe/messages';
import { UserOrganizationsService } from '@fe/services';
import { FieldError } from '@fe/signalform-utilities';
import { AppStore } from '@fe/stores';
import { TranslatePipe } from '@ngx-translate/core';
import { PostStore } from '../store/post-store';

@Component({
  providers: [PostDetailApi, PostEditor],
  selector: 'lib-post-detail',
  imports: [
    DatePipe,
    FormField,
    FieldError,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatChipsModule,
    MatDialogModule,
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSnackBarModule,
    MatTabsModule,
    MatToolbarModule,
    MatTooltipModule,
    TranslatePipe,
  ],
  templateUrl: './post-detail.html',
  styleUrl: './post-detail.scss',
})
export class PostDetail {
  protected readonly store = inject(PostStore);
  private readonly appStore = inject(AppStore);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly editor = inject(PostEditor);
  protected readonly mode = this.editor.nav.mode;
  protected readonly postForm = this.editor.postForm;
  protected readonly currentPost = this.editor.currentPost;
  protected readonly detail = this.editor.detail;
  protected readonly postId = this.editor.nav.id;
  private readonly organizations = inject(UserOrganizationsService).viewerOrganizations(() => this.appStore.user()?.id);
  protected readonly orgIdOptions = computed(() => (this.organizations.hasValue() ? this.organizations.value() : []));
  protected readonly tagsCount = computed(() => this.detail.value()?.tagsCount ?? '–');
  protected readonly categoriesCount = computed(() => this.detail.value()?.categoriesCount ?? '–');
  protected readonly commentsCount = computed(() => this.detail.value()?.commentsCount ?? '–');
  protected readonly likesCount = computed(() => this.detail.value()?.likesCount ?? '–');
  protected readonly groupsCount = computed(() => this.detail.value()?.groupsCount ?? '–');
  protected readonly imagesCount = computed(() => this.detail.value()?.imagesCount ?? '–');
  protected readonly filesCount = computed(() => this.detail.value()?.filesCount ?? '–');

  protected orgDisplayName(orgId: string | null): string {
    if (!orgId) {
      return '';
    }
    return this.orgIdOptions().find((org) => org.id === orgId)?.name ?? orgId;
  }

  protected readonly ownerDisplayName = computed(() => {
    const owner = this.detail.value()?.owner;
    return [owner?.firstName, owner?.lastName].filter(Boolean).join(' ') || this.currentPost()?.ownerId || '';
  });

  protected save(): void {
    if (!this.postForm().valid()) {
      this.snackBar.open('Please fix the form errors', 'OK', { duration: 3000 });
      this.postForm().focusBoundControl();
      return;
    }

    const formValue = this.postForm().value();
    const ownerId = formValue.ownerId || this.appStore.user()?.id || '';
    if (!ownerId) {
      this.snackBar.open('Owner is required', 'OK', { duration: 3000 });
      return;
    }

    const orderPost = formValue.orderPost == null ? null : Number(formValue.orderPost);

    const payload = {
      id: formValue.id || undefined,
      title: formValue.title,
      content: formValue.content,
      orderPost,
      ownerId,
      orgId: formValue.orgId ?? this.appStore.orgId()?.[0] ?? null,
      isPublic: formValue.isPublic,
      published: formValue.published,
    } as unknown as PostWithRelations;

    const wasInAddMode = this.mode() === 'add';

    this.store.savePost(payload);
    this.snackBar.open('Post saved', 'OK', { duration: 3000 });
    this.editor.nav.setMode('view');

    if (wasInAddMode) {
      this.router.navigate(['/posts']);
    }
  }

  protected cancel(): void {
    const wasInAddMode = this.mode() === 'add';
    if (wasInAddMode) {
      this.router.navigate(['/posts']);
      return;
    }

    this.editor.restore();
    this.editor.nav.setMode('view');
  }

  protected add(): void {
    this.editor.add();
    this.snackBar.open('Create a new post', 'OK', { duration: 3000 });
  }

  protected duplicate(): void {
    this.editor.duplicate();
    this.snackBar.open('Post duplicated', 'OK', { duration: 3000 });
  }

  protected softDelete(id: string): void {
    if (!id) {
      this.snackBar.open('Post ID is required for deletion', 'OK', { duration: 3000 });
      return;
    }
    this.confirmDialog.confirmDelete(false).subscribe((result) => {
      if (result) {
        this.store.softDeletePost({ id });
        this.snackBar.open('Post deleted', 'OK', { duration: 3000 });
      }
    });
  }

  protected hardDelete(id: string): void {
    if (!id) {
      this.snackBar.open('Post ID is required for permanent deletion', 'OK', { duration: 3000 });
      return;
    }
    this.confirmDialog.confirmDelete(true).subscribe((result) => {
      if (result) {
        this.store.hardDeletePost({ id });
        this.snackBar.open('Post permanently deleted', 'OK', { duration: 3000 });
      }
    });
  }

  protected nextInvalidField(): void {
    const nextInvalidField = this.postForm().errorSummary()[0];
    if (nextInvalidField) {
      nextInvalidField.fieldTree().focusBoundControl();
    }
  }

  protected goBack(): void {
    this.router.navigate(['/posts/list']);
  }
}
