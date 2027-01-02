import { Apollo } from 'apollo-angular';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ENVIRONMENT_TOKEN,
  IAM_AUTH_TOKEN,
  LOCALSTORAGE_CLEANER_TOKEN,
} from '@fe/tokens';
import { BehaviorSubject } from 'rxjs';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { TodoStore } from '../store/todo-store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TodoDetail } from './todo-detail';

describe('TodoDetail', () => {
  let component: TodoDetail;
  let fixture: ComponentFixture<TodoDetail>;

  const params = new BehaviorSubject(convertToParamMap({}));
  const query = new BehaviorSubject(convertToParamMap({}));
  beforeEach(async () => {
    params.next(convertToParamMap({}));
    query.next(convertToParamMap({}));
    await TestBed.configureTestingModule({
      providers: [
        { provide: Apollo, useValue: {} },
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: params.value, queryParamMap: query.value },
            paramMap: params,
            queryParamMap: query,
          },
        },
        provideTranslateService(),
        TodoStore,
        { provide: IAM_AUTH_TOKEN, useValue: {} },
        { provide: LOCALSTORAGE_CLEANER_TOKEN, useValue: {} },
      ],
      imports: [TodoDetail],
    }).compileComponents();

    fixture = TestBed.createComponent(TodoDetail);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('cancels the previous request and clears the draft on route changes', async () => {
    const http = TestBed.inject(HttpTestingController);
    params.next(convertToParamMap({ id: 'a' }));
    fixture.detectChanges();
    await Promise.resolve();
    const previous = http.expectOne('api/todos/a');
    params.next(convertToParamMap({ id: 'b' }));
    fixture.detectChanges();
    await Promise.resolve();
    expect(previous.cancelled).toBe(true);
    http.expectOne('api/todos/b').flush({
      id: 'b',
      title: 'Second',
      ownerId: 'owner',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-02',
    });
    await Promise.resolve();
    fixture.detectChanges();
    expect(component['todoForm']().value().title).toBe('Second');
    params.next(convertToParamMap({ id: 'c' }));
    fixture.detectChanges();
    expect(component['todoForm']().value().id).toBe('');
    expect(component['currentTodo']()).toBeNull();
  });

  async function loadTodo() {
    params.next(convertToParamMap({ id: 'source', mode: 'view' }));
    fixture.detectChanges();
    await Promise.resolve();
    TestBed.inject(HttpTestingController).expectOne('api/todos/source').flush({
      id: 'source',
      title: 'Draft',
      ownerId: 'owner',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-02',
    });
    await Promise.resolve();
    fixture.detectChanges();
    expect(component['todoForm']().value().id).toBe('source');
    return component['editor'];
  }

  it('restores the original when cancelling edits made across tabs', async () => {
    const editor = await loadTodo();
    query.next(convertToParamMap({ mode: 'edit' }));
    fixture.detectChanges();
    editor.todoForm.title().value.set('Changed');
    query.next(convertToParamMap({ mode: 'edit', tab: '1' }));
    fixture.detectChanges();
    expect(editor.todoForm().value().title).toBe('Changed');
    component['cancel']();
    fixture.detectChanges();
    expect(editor.nav.mode()).toBe('view');
    expect(editor.todoForm().value().title).toBe('Draft');
  });

  it('keeps the duplicated draft when the route updates its mode and tab', async () => {
    const editor = await loadTodo();
    editor.duplicate();
    query.next(convertToParamMap({ mode: 'add', tab: '3' }));
    fixture.detectChanges();
    expect(editor.todoForm().value()).toMatchObject({ title: 'Draft', id: '' });
    expect(component['store'].selectedTabIndex()).toBe(3);
  });
});
