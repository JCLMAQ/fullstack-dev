import { Apollo } from 'apollo-angular';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ENVIRONMENT_TOKEN, IAM_AUTH_TOKEN, LOCALSTORAGE_CLEANER_TOKEN } from '@fe/tokens';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { TodoStore } from '../store/todo-store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TodoDetail } from './todo-detail';

describe('TodoDetail', () => {
  let component: TodoDetail;
  let fixture: ComponentFixture<TodoDetail>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        { provide: Apollo, useValue: {} },
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        provideRouter([]),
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
});
