import { reminder } from './billing-notifications';
const now = new Date('2027-01-01T10:00:00Z');
const end = (days: number) => new Date(+now + days * 86400000);
it('ne déclenche que le rappel courant et distingue une expiration', () => {
  expect(reminder(end(31), now, [7, 30])).toBeUndefined();
  expect(reminder(end(30), now, [7, 30])).toBe(30);
  expect(reminder(end(7), now, [7, 30])).toBe(7);
  expect(reminder(end(1), now, [1, 7])).toBe(1);
  expect(reminder(end(0), now, [1, 7])).toBe(0);
});
