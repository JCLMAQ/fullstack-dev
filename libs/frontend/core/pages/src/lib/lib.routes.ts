import { inject } from '@angular/core';
import { Route, Router } from '@angular/router';
import { IamAuth } from '@fe/auth';
import { CarouselPage } from './carousel-page/carousel-page';
import { FilesPage } from './files-page/files-page';
import { Home } from './home/home';
import { ImagesPage } from './images-page/images-page';
import { PageNotFound } from './page-not-found/page-not-found';

export const pagesRoutes: Route[] = [
  {
    path: 'home',
    component: Home,
    // Both login success and cancellation lead here.
    canActivate: [() => inject(IamAuth).getAccessToken() ? true : inject(Router).parseUrl('/')],
  },
  { path: 'picture', component: ImagesPage },
  { path: 'file', component: FilesPage },
  { path: 'carouselpicture', component: CarouselPage },
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  { path: 'page-not-found', component: PageNotFound },
  { path: '**', component: PageNotFound },
];
