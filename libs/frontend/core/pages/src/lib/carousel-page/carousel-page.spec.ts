import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { IamAuth } from '@fe/auth';
import { ENVIRONMENT_TOKEN, IAM_AUTH_TOKEN, LOCALSTORAGE_CLEANER_TOKEN } from '@fe/tokens';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CarouselPage } from './carousel-page';

describe('CarouselPage', () => {
  let component: CarouselPage;
  let fixture: ComponentFixture<CarouselPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CarouselPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_URL: '/api', defaultLanguage: 'fr' } },
        { provide: IAM_AUTH_TOKEN, useExisting: IamAuth },
        { provide: LOCALSTORAGE_CLEANER_TOKEN, useValue: {} },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CarouselPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
