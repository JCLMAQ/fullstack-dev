import { periodEnd, quote } from './billing';
import type { Price, Subscription } from '@db/prisma';

const at = new Date('2028-04-16Z');
const price = { id: 'p', cents: 2900, cycle: 'MONTH' } as Price;
const sub = {
  status: 'ACTIVE',
  priceId: 'p',
  seats: 20,
  starts: new Date('2028-04-01Z'),
  ends: new Date('2028-05-01Z'),
  nextSeats: null,
} as Subscription;
it('facture les places en plus sur les jours restants', () => {
  expect(quote(sub, price, 22, at)).toMatchObject({
    totalCents: 2900,
    numerator: 15,
    denominator: 30,
    action: 'INCREASE',
  });
});
it('programme une réduction et facture une année complète', () => {
  expect(
    quote(sub, { ...price, id: 'annual', cycle: 'YEAR', cents: 27840 }, 10, at),
  ).toMatchObject({ totalCents: 278400, action: 'SCHEDULE', starts: sub.ends });
});
it('borne les dates de fin et les montants', () => {
  expect(periodEnd(new Date('2028-01-31Z'), 'MONTH')).toEqual(
    new Date('2028-02-29Z'),
  );
  expect(periodEnd(new Date('2028-02-29Z'), 'YEAR')).toEqual(
    new Date('2029-02-28Z'),
  );
  for (const n of [0, -1, 1.5, NaN, 1e9])
    expect(quote(null, price, n, at)).toBeNull();
});
it('ne convertit pas un essai en commande', () => {
  expect(quote(null, price, 10, at, true)).toMatchObject({
    totalCents: 0,
    ends: new Date('2028-04-30Z'),
  });
  expect(quote(sub, price, 10, at, true)).toBeNull();
});
