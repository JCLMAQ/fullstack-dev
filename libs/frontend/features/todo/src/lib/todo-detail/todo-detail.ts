import { TodoRelations } from './todo-relations';
import { TodoEditor } from './todo-editor';
import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialogModule } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { TodoState, TodoWithRelations } from '@db/prisma';
import { ConfirmDialogService } from '@fe/messages';
import { UserOrganizationsService } from '@fe/services';
import { selectionOrder } from '@fe/shared';
import { FieldError } from '@fe/signalform-utilities';
import { AppStore } from '@fe/stores';
import { TranslatePipe } from '@ngx-translate/core';
import { TodoStore } from '../store/todo-store';

@Component({
  providers: [TodoEditor, TodoRelations],
  selector: 'lib-todo-detail',
  imports: [
    DatePipe,
    FormField,
    FieldError,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatDialogModule,
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSnackBarModule,
    MatTabsModule,
    MatToolbarModule,
    MatTooltipModule,
    TranslatePipe,
  ],
  templateUrl: './todo-detail.html',
  styleUrl: './todo-detail.scss',
})
export class TodoDetail {
  protected readonly store = inject(TodoStore);
  private readonly appStore = inject(AppStore);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly editor = inject(TodoEditor);
  protected readonly mode = this.editor.nav.mode;
  protected readonly todoForm = this.editor.todoForm;
  protected readonly currentTodo = this.editor.currentTodo;
  protected readonly todoStateOptions = Object.values(TodoState);
  private readonly organizations = inject(UserOrganizationsService).viewerOrganizations(() => this.appStore.user()?.id);
  protected readonly orgIdOptions = computed(() => (this.organizations.hasValue() ? this.organizations.value() : []));
  protected readonly relations = inject(TodoRelations);
  protected readonly order = selectionOrder(this.store, this.store.todos, {
    selection: 'Selection order applied',
    sort: 'Sort order applied',
    store: 'Store order applied',
  });

  protected orgDisplayName(orgId: string | null): string {
    if (!orgId) {
      return '';
    }
    return this.orgIdOptions().find((org) => org.id === orgId)?.name ?? orgId;
  }

  protected save(): void {
    if (!this.todoForm().valid()) {
      this.snackBar.open('Please fix the form errors', 'OK', { duration: 3000 });
      this.todoForm().focusBoundControl();
      return;
    }

    const formValue = this.todoForm().value();
    const ownerId = formValue.ownerId || this.appStore.user()?.id || '';
    if (!ownerId) {
      this.snackBar.open('Owner is required', 'OK', { duration: 3000 });
      return;
    }

    const payload = {
      id: formValue.id || undefined,
      title: formValue.title,
      content: formValue.content,
      todoState: formValue.todoState,
      orderTodo: Number(formValue.orderTodo ?? 0),
      ownerId,
      orgId: formValue.orgId ?? this.appStore.orgId()?.[0] ?? null,
      isPublic: formValue.isPublic,
      published: formValue.published,
    } as unknown as TodoWithRelations;

    const wasInAddMode = this.mode() === 'add';

    this.store.saveTodo(payload);
    this.snackBar.open('Todo saved', 'OK', { duration: 3000 });
    this.editor.nav.setMode('view');

    // Retourner à la liste si on était en mode création
    if (wasInAddMode) {
      this.router.navigate(['/todos']);
      return;
    }

    this.relations.returnToMainTodo();
  }

  protected cancel(): void {
    const wasInAddMode = this.mode() === 'add';

    // Retourner à la liste si on était en mode création
    if (wasInAddMode) {
      this.router.navigate(['/todos']);
      return;
    }

    this.editor.restore();
    this.editor.nav.setMode('view');

    this.relations.returnToMainTodo();
  }

  protected add(): void {
    this.editor.add();
    this.snackBar.open('Create a new todo', 'OK', { duration: 3000 });
  }

  protected duplicate(): void {
    this.editor.duplicate();
    this.snackBar.open('Todo duplicated', 'OK', { duration: 3000 });
  }

  protected softDelete(id: string): void {
    if (!id) {
      this.snackBar.open('Todo ID is required for deletion', 'OK', { duration: 3000 });
      return;
    }
    this.confirmDialog.confirmDelete(false).subscribe((result) => {
      if (result) {
        this.store.softDeleteTodo({ id });
        this.snackBar.open('Todo soft deleted', 'OK', { duration: 3000 });
      }
    });
  }

  protected hardDelete(id: string): void {
    if (!id) {
      this.snackBar.open('Todo ID is required for permanent deletion', 'OK', { duration: 3000 });
      return;
    }
    this.confirmDialog.confirmDelete(true).subscribe((result) => {
      if (result) {
        this.store.hardDeleteTodo({ id });
        this.snackBar.open('Todo permanently deleted', 'OK', { duration: 3000 });
      }
    });
  }

  protected nextInvalidField() {
    const nextInvalidField = this.todoForm().errorSummary()[0];
    if (nextInvalidField) {
      nextInvalidField.fieldTree().focusBoundControl();
    }
  }

  protected goBack(): void {
    this.router.navigate(['/todos/list']);
  }
}
