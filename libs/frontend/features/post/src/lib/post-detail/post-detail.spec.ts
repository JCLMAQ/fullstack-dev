import { inject } from '@angular/core';
import { InMemoryCache } from '@apollo/client/core';
import { provideApollo } from 'apollo-angular';
import { HttpLink } from 'apollo-angular/http';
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
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { PostStore } from '../store/post-store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PostDetail } from './post-detail';

describe('PostDetail', () => {
  let component: PostDetail;
  let fixture: ComponentFixture<PostDetail>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideApollo(() => ({
          cache: new InMemoryCache(),
          link: inject(HttpLink).create({ uri: '/api/graphql' }),
        })),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        provideRouter([]),
        provideTranslateService(),
        PostStore,
        { provide: IAM_AUTH_TOKEN, useValue: {} },
        { provide: LOCALSTORAGE_CLEANER_TOKEN, useValue: {} },
      ],
      imports: [PostDetail],
    }).compileComponents();

    fixture = TestBed.createComponent(PostDetail);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
    TestBed.inject(HttpTestingController).expectNone('/api/graphql');
  });

  it('loads the selected post with the generated document and handles a missing post', async () => {
    component['postId'].set('p');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const request = http.expectOne('/api/graphql');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      operationName: 'PostDetail',
      variables: { id: 'p' },
    });
    request.flush({ data: { post: null } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[role=alert]').textContent,
    ).toContain('indisponible');
  });
});
