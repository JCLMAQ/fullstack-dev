import { businessDate, party, tax } from './billing-documents';

it('calcule la TVA en centimes et arrondit les demi-centimes vers le haut', () => {
  expect(tax(58000, 2100)).toEqual({
    netCents: 58000,
    taxCents: 12180,
    grossCents: 70180,
  });
  expect(tax(50, 2100).taxCents).toBe(11);
  expect(tax(278400, 0).grossCents).toBe(278400);
  expect(() => tax(1, -1)).toThrow();
  expect(() => tax(2147483647, 2100)).toThrow();
});

it('utilise la date civile belge pour la série annuelle', () => {
  expect(businessDate(new Date('2026-12-31T23:01:00Z'))).toBe('2027-01-01');
});

it('normalise le numéro belge, vérifie la clé et encode le destinataire Peppol', () => {
  const data = {
    name: 'Exemple',
    country: 'be',
    vat: 'BE 0123.456.749',
    city: 'Namur',
    postal: '5000',
    street: 'Rue A',
    email: 'a@example.test',
    scheme: '',
    endpoint: '',
    reference: 'ABC',
  };
  expect(party(data)).toMatchObject({
    vat: 'BE0123456749',
    scheme: '0208',
    endpoint: '0123456749',
  });
  expect(() => party({ ...data, vat: 'BE0123456748' })).toThrow();
  expect(() => party({ ...data, name: 'a\u0000b' })).toThrow();
  expect(() => party({ ...data, reference: '' })).toThrow();
});
