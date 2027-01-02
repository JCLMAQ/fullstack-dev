import {
  computed,
  effect,
  inject,
  Injectable,
  linkedSignal,
  untracked,
} from '@angular/core';
import { form } from '@angular/forms/signals';
import { detailNavigation } from '@fe/shared';
import { AppStore } from '@fe/stores';
import { TodoStore } from '../store/todo-store';
import { todoDetailSchema, type TodoFormData } from './todo-detail.schema';
import { TodoState } from '@db/prisma';
import { TodoService } from '../services/todo-service';

const defaultTodoData: TodoFormData = {
  id: '',
  numSeq: 0,
  title: '',
  content: '',
  todoState: TodoState.CREATION,
  orderTodo: 0,
  ownerId: '',
  orgId: null,
  isPublic: false,
  published: true,
  createdAt: null,
  updatedAt: null,
};

@Injectable()
export class TodoEditor {
  private readonly appStore = inject(AppStore);
  private readonly store = inject(TodoStore);
  readonly nav = detailNavigation(
    this.store,
    '/todos',
    () => this.store.todos()[0]?.id,
  );
  private readonly cached = computed(() =>
    this.store.todos().find((item) => item.id === this.nav.id()),
  );
  private readonly remote = inject(TodoService).getTodoByIdResource(() =>
    this.cached() ? null : this.nav.id(),
  );
  readonly currentTodo = computed(() => {
    const todo =
      this.cached() ?? (this.remote.hasValue() ? this.remote.value() : null);
    return todo?.id === this.nav.id() ? todo : null;
  });

  private readonly initial = computed<TodoFormData>(() => {
    if (this.nav.mode() === 'add') return untracked(() => this.blank());
    const selectedTodo = this.currentTodo();
    if (!selectedTodo) return { ...defaultTodoData };
    return {
      id: selectedTodo.id,
      numSeq: selectedTodo.numSeq,
      title: selectedTodo.title ?? '',
      content: selectedTodo.content ?? '',
      todoState: selectedTodo.todoState ?? TodoState.CREATION,
      orderTodo: selectedTodo.orderTodo ?? 0,
      ownerId: selectedTodo.ownerId ?? '',
      orgId: selectedTodo.orgId ?? null,
      isPublic: selectedTodo.isPublic ?? false,
      published: selectedTodo.published ?? false,
      createdAt: selectedTodo.createdAt ?? null,
      updatedAt: selectedTodo.updatedAt ?? null,
    };
  });
  private readonly draft = linkedSignal(this.initial);
  readonly todoForm = form(this.draft, todoDetailSchema(this.nav.mode));

  constructor() {
    // Reset field status on record changes, keeping edits made after a mode switch.
    effect(() => {
      const initial = this.initial();
      untracked(() => {
        if (initial.id) this.store.initNavButton(initial.id);
        this.todoForm().reset(this.draft());
      });
    });
  }

  private blank() {
    return {
      ...defaultTodoData,
      ownerId: this.appStore.user()?.id ?? '',
      orgId: this.appStore.orgId()?.[0] ?? null,
    };
  }
  add() {
    this.nav.setMode('add');
    this.todoForm().reset(this.blank());
  }
  restore() {
    this.todoForm().reset({ ...this.initial() });
  }
  reset() {
    this.todoForm().reset({ ...defaultTodoData });
    this.todoForm().focusBoundControl();
  }
  duplicate(): void {
    const source = this.todoForm().value();
    const ownerId = source.ownerId || this.appStore.user()?.id || '';
    const orgId = source.orgId ?? this.appStore.orgId()?.[0] ?? null;

    this.nav.setMode('add');
    this.todoForm().reset({
      ...defaultTodoData,
      title: source.title ?? '',
      content: source.content ?? '',
      todoState: source.todoState ?? TodoState.CREATION,
      orderTodo: Number(source.orderTodo ?? 0),
      ownerId,
      orgId,
      isPublic: !!source.isPublic,
      published: !!source.published,
    });
  }
}
