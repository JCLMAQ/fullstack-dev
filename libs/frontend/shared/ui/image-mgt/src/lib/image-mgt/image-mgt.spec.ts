import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ImageMgt } from './image-mgt';

describe('ImageMgt', () => {
  let component: ImageMgt;
  let fixture: ComponentFixture<ImageMgt>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImageMgt],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateService(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_URL: '/api', defaultLanguage: 'fr' } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ImageMgt);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
