import { jest } from '@jest/globals';
import { AppStore } from '@fe/stores';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { IamAuth } from '@fe/auth';
import {
  ENVIRONMENT_TOKEN,
  IAM_AUTH_TOKEN,
  LOCALSTORAGE_CLEANER_TOKEN,
} from '@fe/tokens';
import { MatDialogRef } from '@angular/material/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UserAvatarEditor } from './user-avatar-editor';

describe('UserAvatarEditor', () => {
  let component: UserAvatarEditor;
  let fixture: ComponentFixture<UserAvatarEditor>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserAvatarEditor],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AppStore, useValue: { updateUserAvatar: jest.fn() } },
        provideTranslateService(),
        {
          provide: ENVIRONMENT_TOKEN,
          useValue: {
            API_BACKEND_URL: 'http://localhost:3000',
            API_BACKEND_PREFIX: 'api',
            defaultLanguage: 'fr',
          },
        },
        { provide: IAM_AUTH_TOKEN, useExisting: IamAuth },
        { provide: LOCALSTORAGE_CLEANER_TOKEN, useValue: {} },
        { provide: MatDialogRef, useValue: { close: () => undefined } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UserAvatarEditor);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('enregistre une photo une seule fois et met à jour le menu après confirmation', async () => {
    const photo = 'data:image/png;base64,AAAA';
    const http = TestBed.inject(HttpTestingController);
    const update = jest.spyOn(TestBed.inject(AppStore), 'updateUserAvatar');
    const close = jest.spyOn(component.dialogRef, 'close');
    component.selectedPhoto.set(photo);
    const pending = component.save();
    await component.save();
    const req = http.expectOne({
      method: 'PUT',
      url: '/api/authentication/update-photo',
    });
    expect(req.request.body).toEqual({ photoUrl: photo });
    expect(update).not.toHaveBeenCalled();
    req.flush({ success: true, photoUrl: photo, message: 'OK' });
    await pending;
    expect(update).toHaveBeenCalledWith(photo);
    expect(close).toHaveBeenCalledWith(true);
    http.verify();
  });
  it('conserve la sélection si la mise à jour échoue', async () => {
    const http = TestBed.inject(HttpTestingController);
    const close = jest.spyOn(component.dialogRef, 'close');
    component.selectPhoto('🙂');
    const pending = component.save();
    http
      .expectOne('/api/authentication/update-photo')
      .flush({}, { status: 500, statusText: 'Erreur' });
    await pending;
    expect(component.selectedPhoto()).toBe('🙂');
    expect(component.saving()).toBe(false);
    expect(close).not.toHaveBeenCalled();
    http.verify();
  });
});
