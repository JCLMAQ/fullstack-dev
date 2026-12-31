import { HttpTestingController } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppStore } from '@fe/stores';
import { layoutTestProviders } from '../../../layout-test-providers';
import { BillingNotices } from './billing-notices';

it('affiche les alertes, met à jour le compteur et vide la boîte à la déconnexion', () => {
  const user = signal<{ id: string } | null>({ id: 'm' });
  TestBed.configureTestingModule({
    imports: [BillingNotices],
    providers: [
      ...layoutTestProviders,
      { provide: AppStore, useValue: { user } },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(BillingNotices);
  fixture.detectChanges();
  TestBed.tick();
  const inbox = fixture.componentInstance.inbox;
  const url = '/api/billing/notifications';
  inbox.reload();
  const item = {
    id: 'n',
    company: 'Test',
    message: 'Quota épuisé',
    createdAt: '2026-12-30T00:00:00Z',
    readAt: null,
  };
  http.expectOne(url).flush([item]);
  fixture.detectChanges();
  expect(inbox.unread()).toBe(1);
  expect(fixture.nativeElement.textContent).toContain(item.message);
  fixture.nativeElement.querySelector('article button').click();
  http.expectOne({ method: 'POST', url: url + '/n/read' }).flush({ id: 'n' });
  http.expectOne(url).flush([{ ...item, readAt: item.createdAt }]);
  expect(inbox.unread()).toBe(0);
  user.set(null);
  TestBed.tick();
  expect(inbox.items()).toEqual([]);
  http.verify();
});
