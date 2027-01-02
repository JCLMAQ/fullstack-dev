import { DirectoryApi, type Company } from './directory-api';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatChipsModule } from '@angular/material/chips';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';

@Component({
  providers: [DirectoryApi],
  selector: 'lib-admin-directory',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatChipsModule,
    MatExpansionModule,
    MatProgressBarModule,
    MatSelectModule,
    DatePipe,
  ],
  templateUrl: './directory.html',
  styleUrl: './directory.scss',
})
export class Directory {
  readonly mode = input.required<'companies' | 'customers'>();
  readonly id = input<string>();
  readonly clients = computed(() => this.mode() === 'customers');
  readonly root = computed(() => '/' + this.mode());
  readonly heading = computed(() =>
    this.clients() ? 'Clients' : 'Entreprises',
  );
  private readonly api = inject(DirectoryApi);
  private readonly router = inject(Router);
  readonly list = this.api.list();
  readonly current = computed(() =>
    this.list.hasValue()
      ? this.list.value().find((c) => c.id === this.id())
      : undefined,
  );
  readonly details = this.api.details(this.current);
  readonly query = signal('');
  readonly filter = signal('');
  readonly saving = signal(false);
  readonly message = signal('');
  readonly editing = signal(false);
  readonly stages = ['PROSPECT', 'QUALIFIED', 'OFFER', 'CUSTOMER', 'LOST'];
  readonly channels = ['NOTE', 'CALL', 'EMAIL', 'MEETING'];
  readonly labels: Record<string, string> = {
    PROSPECT: 'Prospect',
    QUALIFIED: 'Qualifié',
    OFFER: 'Offre envoyée',
    CUSTOMER: 'Client',
    LOST: 'Perdu',
    NOTE: 'Note',
    CALL: 'Appel',
    EMAIL: 'E-mail',
    MEETING: 'Rendez-vous',
    ACTIVE: 'Actif',
    ARCHIVED: 'Archivé',
    SUSPENDED: 'Suspendu',
    INVITED: 'Invité',
    TERMINATED: 'Terminé',
    TRIAL: 'En essai',
    EXPIRED: 'Expiré',
    PAST_DUE: 'En retard',
    CANCELLED: 'Résilié',
  };
  readonly filtered = computed(() => {
    if (!this.list.hasValue()) return [];
    const term = this.query().trim().toLocaleLowerCase();
    return (
      this.list
        .value()
        ?.filter(
          (c) =>
            (!this.filter() ||
              this.filter() === (this.clients() ? this.stage(c) : c.status)) &&
            [
              c.legalName,
              c.code,
              c.tradeName,
              c.enterpriseNumber,
              c.vatNumber,
              c.subscription?.price.name,
            ].some((v) => v?.toLocaleLowerCase().includes(term)),
        ) ?? []
    );
  });
  stage(c: Company) {
    return c.stage || (c.subscription ? 'CUSTOMER' : 'PROSPECT');
  }
  siteName(id?: string) {
    return this.details.value()?.structures.find((s) => s.id === id)?.name;
  }
  contactName(id?: string) {
    return this.details.value()?.contacts.find((c) => c.id === id)?.name;
  }
  async save(
    event: SubmitEvent,
    action: 'create' | 'edit' | 'structures' | 'contacts' | 'interactions',
  ) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const company = this.current();
    const originalId = this.id();
    if (this.saving()) return;
    const data: Record<string, string> = {};
    new FormData(form).forEach((value, key) => {
      if (typeof value === 'string' && value.trim()) data[key] = value.trim();
    });
    let path = '';
    if (action !== 'create') {
      if (!company) return;
      path = '/' + encodeURIComponent(company.id);
      if (action !== 'edit') path += '/' + action;
    }
    this.saving.set(true);
    this.message.set('');
    try {
      const result = await this.api.save(path, data);
      if (this.id() !== originalId) return;
      form.reset();
      this.editing.set(false);
      if (['create', 'edit', 'interactions'].includes(action))
        this.list.reload();
      if (action === 'create')
        await this.router.navigate(['/companies'], {
          queryParams: { id: result.id },
        });
      else this.details.reload();
      this.message.set('Enregistrement effectué.');
    } catch (error) {
      const reason =
        error instanceof HttpErrorResponse && [400, 409].includes(error.status)
          ? error.error?.message
          : null;
      this.message.set(
        typeof reason === 'string'
          ? reason
          : 'Enregistrement impossible. Vérifiez les champs et vos droits.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
