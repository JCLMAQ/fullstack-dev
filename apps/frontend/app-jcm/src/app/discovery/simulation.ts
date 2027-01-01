import { computed, signal } from '@angular/core';
import { companyRights } from '@db/prisma';

export const profiles = {
  COMPANY_ADMIN: 'Administration',
  SITE_MANAGER: 'Responsable de site',
  PREVENTION_ADVISOR: 'Conseil en prévention',
  WORKER: 'Travailleur',
  AUDITOR: 'Audit',
};
type Profile = keyof typeof profiles;

function initial() {
  return {
    seats: 5,
    workers: [
      {
        name: 'Lina Simon',
        job: 'Soudeuse',
        site: 'Verviers',
        equipment: 'Masque de soudage',
        issued: true,
      },
      {
        name: 'Luc Petit',
        job: 'Cariste',
        site: 'Verviers',
        equipment: 'Gilet haute visibilité',
        issued: false,
      },
      {
        name: 'Alix Colin',
        job: 'Technicienne',
        site: 'Namur',
        equipment: 'Gants isolants',
        issued: true,
      },
    ],
    risks: [
      {
        site: 'Verviers',
        title: 'Fumées de soudage',
        action: 'Contrôler l’aspiration à la source',
        validated: false,
      },
      {
        site: 'Verviers',
        title: 'Collision avec un chariot',
        action: 'Baliser les voies piétonnes',
        validated: true,
      },
      {
        site: 'Namur',
        title: 'Contact électrique',
        action: 'Consigner le tableau avant intervention',
        validated: true,
      },
    ],
    reports: ['Verviers · Marquage au sol effacé au quai 2'],
    history: ['Namur · Vérification des gants isolants'],
  };
}

export class Simulation {
  readonly profile = signal<Profile>('COMPANY_ADMIN');
  readonly data = signal(initial());
  readonly site = computed(() =>
    this.profile() === 'AUDITOR'
      ? 'Namur'
      : this.profile() === 'COMPANY_ADMIN'
        ? ''
        : 'Verviers',
  );
  readonly workers = computed(() =>
    this.data().workers.filter((w, i) =>
      this.profile() === 'WORKER'
        ? i === 0
        : !this.site() || w.site === this.site(),
    ),
  );
  readonly risks = computed(() =>
    this.data().risks.filter((r) => !this.site() || r.site === this.site()),
  );
  readonly profiles = Object.entries(profiles).map(([code, name]) => ({
    code: code as Profile,
    name,
  }));
  private readonly key: string;
  constructor(userId: string) {
    this.key = 'discovery.v1.' + userId;
    try {
      const raw = sessionStorage.getItem(this.key);
      if (raw) {
        const saved = JSON.parse(raw);
        if (
          Number.isInteger(saved?.seats) &&
          ['workers', 'risks', 'reports', 'history'].every((k) =>
            Array.isArray(saved[k]),
          )
        )
          this.data.set(saved);
      }
    } catch {
      /* Private browsing can disable storage. */
    }
  }
  can(permission: string) {
    return companyRights[this.profile()].includes(permission);
  }
  private save(state: ReturnType<typeof initial>) {
    this.data.set(state);
    try {
      sessionStorage.setItem(this.key, JSON.stringify(state));
    } catch {
      /* Keep this page usable in memory. */
    }
  }
  reset() {
    this.save(initial());
    this.profile.set('COMPANY_ADMIN');
  }
  report(text: string) {
    if (!this.can('hazard.report') || !text.trim()) return;
    const d = this.data();
    this.save({
      ...d,
      reports: ['Verviers · ' + text.trim().slice(0, 200), ...d.reports],
    });
  }
  addRisk(title: string, action: string) {
    if (!this.can('risk.create') || !title.trim() || !action.trim()) return;
    const d = this.data();
    const risk = {
      site: 'Verviers',
      title: title.trim(),
      action: action.trim(),
      validated: false,
    };
    this.save({ ...d, risks: [risk, ...d.risks] });
  }
  validate(risk: ReturnType<typeof initial>['risks'][number]) {
    if (!this.can('risk.validate')) return;
    const d = this.data();
    this.save({
      ...d,
      risks: d.risks.map((r) =>
        r === risk && r.site === this.site() ? { ...r, validated: true } : r,
      ),
      history: ['Verviers · Validation de ' + risk.title, ...d.history],
    });
  }
  issue(name: string) {
    if (!this.can('allocation.manage')) return;
    const d = this.data();
    this.save({
      ...d,
      workers: d.workers.map((w) =>
        w.name === name && w.site === this.site() ? { ...w, issued: true } : w,
      ),
      history: ['Verviers · Équipement remis à ' + name, ...d.history],
    });
  }
  resize(delta: number) {
    const d = this.data();
    if (this.can('subscription.change') && d.seats + delta >= d.workers.length)
      this.save({ ...d, seats: d.seats + delta });
  }
}
