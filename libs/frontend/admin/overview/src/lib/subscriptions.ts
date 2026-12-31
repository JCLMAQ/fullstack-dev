import { httpResource } from '@angular/common/http';
import { inject } from '@angular/core';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';

interface Subscription {
  companyId: string;
  legalName: string;
  name: string;
  seats: number;
  used: number;
  status: string;
  ends: string;
}

export function subscriptions(enabled: () => boolean) {
  const prefix = inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX.replace(
    /^\/+|\/+$/g,
    '',
  );
  const url = (prefix ? '/' + prefix : '') + '/platform/billing/subscriptions';
  return httpResource<Subscription[]>(() => (enabled() ? url : undefined));
}
