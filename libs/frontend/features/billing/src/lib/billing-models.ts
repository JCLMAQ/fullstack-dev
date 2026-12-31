export interface Price {
  id: string;
  name: string;
  cycle: string;
  features: string;
  cents: number;
  publishedAt: string;
}
export interface Limits {
  guestLimit: number;
  exemptLimit: number;
  maxFreeDays: number;
}
export interface Contract extends Limits {
  companyId: string;
  status: string;
  seats: number;
  ends: string;
  nextSeats: number | null;
}
