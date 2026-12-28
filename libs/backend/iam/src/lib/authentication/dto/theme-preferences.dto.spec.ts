import { ValidationPipe } from '@nestjs/common';
import { ThemePreferencesDto } from './theme-preferences.dto';

describe('ThemePreferencesDto', () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const palette = {
    baseId: 'red', primary: '#abc', primaryLight: '#fff', primaryDark: '#000',
    background: '#123456', ripple: '#1234561e', error: '#c00',
  };
  const theme = { mode: 'system', color: 'easy', light: palette, dark: palette };
  const validate = (body: unknown) => pipe.transform(body, { type: 'body', metatype: ThemePreferencesDto });

  it('accepts both palettes including translucent colors', async () => {
    await expect(validate(theme)).resolves.toEqual(theme);
  });

  it.each([
    { userId: 'other' }, { color: 'unknown' }, { mode: 'unknown' },
    { dark: [] }, { light: { ...palette, primary: 'invalid' } },
    { dark: { ...palette, baseId: 'unknown' } },
  ])('rejects invalid theme data %j', async patch => {
    await expect(validate({ ...theme, ...patch })).rejects.toThrow();
  });
});
