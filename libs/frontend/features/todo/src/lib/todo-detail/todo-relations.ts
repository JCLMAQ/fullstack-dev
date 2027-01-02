import { computed, inject, Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { TodoState, TodoWithRelations } from '@db/prisma';
import { ConfirmDialogService } from '@fe/messages';
import { AppStore } from '@fe/stores';
import { TodoStore } from '../store/todo-store';
import { TodoEditor } from './todo-editor';

@Injectable()
export class TodoRelations {
  private readonly editor = inject(TodoEditor);
  private readonly store = inject(TodoStore);
  private readonly appStore = inject(AppStore);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly subTodosTabIndex = 3;
  readonly mainTodoData = computed(() => {
    const todo = this.editor.currentTodo();
    if (!todo?.mainTodoId) return null;
    return this.store.todos().find((t) => t.id === todo.mainTodoId) ?? null;
  });

  readonly subTodosData = computed(() => {
    const todo = this.editor.currentTodo();
    if (!todo) return [];
    return this.store.todos().filter((t) => t.mainTodoId === todo.id);
  });

  readonly linkedTasksData = computed(() => {
    const todo = this.editor.currentTodo();
    return todo?.Tasks ?? [];
  });

  // Sub-todos management
  addSubTodo(): void {
    const currentTodo = this.editor.currentTodo();
    if (!currentTodo) {
      this.snackBar.open('No current todo to add sub-todo', 'OK', {
        duration: 3000,
      });
      return;
    }

    const ownerId = this.appStore.user()?.id ?? '';
    const orgId = currentTodo.orgId ?? this.appStore.orgId()?.[0] ?? null;
    const maxOrder = Math.max(
      0,
      ...this.subTodosData().map((t) => t.orderTodo),
    );

    const newSubTodo: TodoWithRelations = {
      title: 'New Sub-Todo',
      content: '',
      todoState: TodoState.CREATION,
      orderTodo: maxOrder + 1,
      ownerId,
      orgId,
      isPublic: currentTodo.isPublic,
      published: currentTodo.published,
      mainTodoId: currentTodo.id,
    } as TodoWithRelations;

    this.store.saveTodo(newSubTodo);
    this.snackBar.open('Sub-todo created', 'OK', { duration: 3000 });
    this.editor.nav.setTab(this.subTodosTabIndex);
  }

  returnToMainTodo(): void {
    const mainTodo = this.mainTodoData();
    if (mainTodo) {
      this.router.navigate(['/todos/detail', mainTodo.id], {
        queryParams: { tab: this.subTodosTabIndex },
      });
    }
  }

  editSubTodo(subTodo: TodoWithRelations): void {
    this.router.navigate(['/todos/detail', subTodo.id], {
      queryParams: { mode: 'edit', tab: 0 },
    });
  }

  deleteSubTodo(id: string): void {
    if (!id) {
      this.snackBar.open('Sub-todo ID is required for deletion', 'OK', {
        duration: 3000,
      });
      return;
    }
    this.confirmDialog.confirmDelete(false).subscribe((result) => {
      if (result) {
        this.store.softDeleteTodo({ id });
        this.snackBar.open('Sub-todo deleted', 'OK', { duration: 3000 });
      }
    });
  }

  // Linked tasks management
  navigateToTask(taskId: string): void {
    this.router.navigate(['/tasks/detail', taskId]);
  }
}
