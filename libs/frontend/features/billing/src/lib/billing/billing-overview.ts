import type { Price, Limits, Contract } from '../billing-models';
import type { Ledger } from '../billing-documents/ledger';

interface Pool {
  id: string;
  name: string;
  limit: number;
  assigned: number;
  delegated: number;
  available: number;
  active: boolean;
}
export interface Line {
  tax?: { rateBps: number; taxCents: number; grossCents: number };
  plan: string;
  cycle: string;
  quantity: number;
  starts: string;
  ends: string;
  unitCents: number;
  numerator: number;
  denominator: number;
  action: string;
  seats: number;
  totalCents: number;
  expires: string;
}
export interface Overview extends Ledger {
  companyId: string;
  membershipId: string;
  local?: Pool;
  central?: Pick<Pool, 'available' | 'delegated'>;
  structures: Pool[];
  policy?: Limits & { guests: number; exempt: number };
  delegations: {
    id: string;
    membershipId: string;
    structureId: string;
    scope: string;
  }[];
  name: string;
  permissions: string[];
  prices: Price[];
  contract?: Price;
  next?: Price;
  subscription: Contract | null;
  used: number;
  available: number;
  members: {
    id: string;
    email: string;
    status: string;
    license?: {
      category: string;
      assignedAt: string;
      expiresAt?: string;
      reason?: string;
      expired?: boolean;
      structureId?: string;
    };
  }[];

  history: {
    id: string;
    createdAt: string;
    action: string;
    actorId: string;
    request?: { structureId: string; seats: number };
  }[];
}
