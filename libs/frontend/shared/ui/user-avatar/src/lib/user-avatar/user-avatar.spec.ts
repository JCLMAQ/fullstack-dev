import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UserAvatar } from './user-avatar';

describe('UserAvatar', () => {
  let component: UserAvatar;
  let fixture: ComponentFixture<UserAvatar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserAvatar],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateService(),
        {
          provide: ENVIRONMENT_TOKEN,
          useValue: { API_BACKEND_URL: '/api', defaultLanguage: 'fr' },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UserAvatar);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('affiche la nouvelle photo même après une erreur sur la précédente', () => {
    fixture.componentRef.setInput('photoUrl', '/files/avatars/missing.jpg');
    fixture.detectChanges();
    const image: HTMLImageElement = fixture.nativeElement.querySelector('img');
    image.dispatchEvent(new Event('error'));
    expect(component.getImageSrc()).toBe('person-placeholder.png');
    fixture.componentRef.setInput('photoUrl', 'data:image/png;base64,AAAA');
    fixture.detectChanges();
    expect(image.getAttribute('src')).toBe('data:image/png;base64,AAAA');
  });
});
