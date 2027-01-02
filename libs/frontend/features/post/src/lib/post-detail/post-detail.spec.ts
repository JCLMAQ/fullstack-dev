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
import { BehaviorSubject } from 'rxjs';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { PostStore } from '../store/post-store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PostDetail } from './post-detail';

describe('PostDetail', () => {
  let component: PostDetail;
  let fixture: ComponentFixture<PostDetail>;

  const params = new BehaviorSubject(convertToParamMap({}));
  const query = new BehaviorSubject(convertToParamMap({}));
  beforeEach(async () => {
    params.next(convertToParamMap({}));
    query.next(convertToParamMap({}));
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
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: params.value, queryParamMap: query.value },
            paramMap: params,
            queryParamMap: query,
          },
        },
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
    params.next(convertToParamMap({ id: 'p' }));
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
