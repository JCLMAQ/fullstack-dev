import type { Price, Subscription } from '@db/prisma';

const day = 86400000;
export function periodEnd(start: Date, cycle: string) {
  const end = new Date(start);
  end.setUTCMonth(start.getUTCMonth() + (cycle === 'YEAR' ? 12 : 1), 1);
  const last = new Date(end);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  end.setUTCDate(Math.min(start.getUTCDate(), last.getUTCDate()));
  return end;
}

export function currentPrices(prices: Price[], now: Date) {
  const latest = new Map<string, Price>();
  for (const price of prices) {
    const key = price.plan + '/' + price.cycle;
    const previous = latest.get(key);
    if (
      price.publishedAt <= now &&
      (!previous || previous.publishedAt < price.publishedAt)
    )
      latest.set(key, price);
  }
  return [...latest.values()];
}

export function quote(
  sub: Subscription | null,
  price: Price,
  seats: number,
  at: Date,
  trial = false,
) {
  if (
    !Number.isSafeInteger(seats) ||
    seats < 1 ||
    seats > Math.floor(2147483647 / price.cents)
  )
    return null;
  if (
    sub &&
    (trial || sub.starts > at || ['SUSPENDED', 'PAST_DUE'].includes(sub.status))
  )
    return null;
  const running =
    sub && at < sub.ends && ['ACTIVE', 'TRIAL'].includes(sub.status);
  const immediate =
    running &&
    sub.status === 'ACTIVE' &&
    sub.priceId === price.id &&
    seats > sub.seats;
  if (immediate && sub.nextSeats !== null) return null;
  const action = trial
    ? 'TRIAL'
    : immediate
      ? 'INCREASE'
      : running
        ? 'SCHEDULE'
        : 'START';
  const starts = running && !immediate ? sub.ends : at;
  const ends = trial
    ? new Date(+at + 14 * day)
    : immediate
      ? sub.ends
      : periodEnd(starts, price.cycle);
  const quantity = immediate ? seats - sub.seats : seats;
  const calendar = (date: Date) => Math.floor(+date / day);
  const denominator = immediate ? calendar(ends) - calendar(sub.starts) : 1;
  const numerator = immediate ? calendar(ends) - calendar(at) : 1;
  if (denominator < 1) return null;
  const amount = BigInt(quantity) * BigInt(price.cents) * BigInt(numerator);
  const totalCents = trial
    ? 0
    : Number(
        (amount + BigInt(Math.floor(denominator / 2))) / BigInt(denominator),
      );
  return {
    action,
    revision: sub?.revision ?? 0,
    priceId: price.id,
    plan: price.plan,
    cycle: price.cycle,
    currency: price.currency,
    unitCents: price.cents,
    seats,
    quantity,
    starts,
    ends,
    numerator,
    denominator,
    totalCents,
    at,
    expires: new Date(+at + 600000),
  };
}
