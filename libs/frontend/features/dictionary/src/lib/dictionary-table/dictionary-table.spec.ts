import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ENVIRONMENT_TOKEN, IAM_AUTH_TOKEN, LOCALSTORAGE_CLEANER_TOKEN } from '@fe/tokens';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DictionaryTable } from './dictionary-table';

describe('DictionaryTable', () => {
  let component: DictionaryTable;
  let fixture: ComponentFixture<DictionaryTable>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        provideRouter([]),
        provideTranslateService(),
        { provide: IAM_AUTH_TOKEN, useValue: {} },
        { provide: LOCALSTORAGE_CLEANER_TOKEN, useValue: {} },
      ],
      imports: [DictionaryTable],
    }).compileComponents();

    fixture = TestBed.createComponent(DictionaryTable);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
