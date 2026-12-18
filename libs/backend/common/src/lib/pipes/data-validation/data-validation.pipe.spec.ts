import { z } from 'zod';
import { ZodValidationPipe } from './data-validation.pipe';

describe('ZodValidationPipe', () => {
  it('should be defined', () => {
    expect(new ZodValidationPipe(z.string())).toBeDefined();
  });
});
