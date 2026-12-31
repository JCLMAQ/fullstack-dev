import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminBilling } from './admin-billing';

it('affiche la progression puis le résultat de la commande', () => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(AdminBilling);
  fixture.componentRef.setInput('heading', 'Tarifs');
  fixture.componentRef.setInput('busy', true);
  fixture.componentRef.setInput('message', 'Terminé');
  fixture.detectChanges();
  const status = fixture.nativeElement.querySelector('[role=status]');
  expect(status.textContent).toContain('Chargement');
  fixture.componentRef.setInput('busy', false);
  fixture.detectChanges();
  expect(status.textContent).toContain('Terminé');
});
