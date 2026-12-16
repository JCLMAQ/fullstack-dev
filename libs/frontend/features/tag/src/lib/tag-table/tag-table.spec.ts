import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ENVIRONMENT_TOKEN, IAM_AUTH_TOKEN, LOCALSTORAGE_CLEANER_TOKEN } from '@fe/tokens';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { TagStore } from '../store/tag-store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TagTable } from './tag-table';

describe('TagTable', () => {
  let component: TagTable;
  let fixture: ComponentFixture<TagTable>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        provideRouter([]),
        provideTranslateService(),
        TagStore,
        { provide: IAM_AUTH_TOKEN, useValue: {} },
        { provide: LOCALSTORAGE_CLEANER_TOKEN, useValue: {} },
      ],
      imports: [TagTable],
    }).compileComponents();

    fixture = TestBed.createComponent(TagTable);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
