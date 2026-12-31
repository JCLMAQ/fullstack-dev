import { ValidationPipe } from '@nestjs/common';
import sharp from 'sharp';
import { BrandingInput, normalizeLogo } from './company-branding.controller';

describe('Company branding', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
  const validate = (data: unknown) =>
    pipe.transform(data, { type: 'body', metatype: BrandingInput });

  it('can clear both fields explicitly', async () => {
    const empty = { logo: null, theme: null };
    await expect(validate(empty)).resolves.toEqual(empty);
  });

  it.each([
    { logo: null },
    { logo: 'https://example.com/image.png', theme: null },
    { logo: 'data:image/svg+xml;base64,YQ==', theme: null },
    { logo: null, theme: { color: 'invalid' } },
    { logo: null, theme: null, companyId: 'other' },
  ])('rejects invalid input %j', async (data) => {
    await expect(validate(data)).rejects.toThrow();
  });

  it('decodes and resizes images and rejects mislabeled files', async () => {
    const png = await sharp({
      create: { width: 1024, height: 256, channels: 3, background: 'red' },
    })
      .png()
      .toBuffer();
    const logo = 'data:image/png;base64,' + png.toString('base64');
    const result = await normalizeLogo(logo);
    expect(result).toMatch(/^data:image\/webp;base64,/);
    const metadata = await sharp(
      Buffer.from(result!.split(',')[1], 'base64'),
    ).metadata();
    expect(metadata).toMatchObject({ width: 512, height: 128 });
    await expect(normalizeLogo(logo.replace('png', 'jpeg'))).rejects.toThrow();
    await expect(normalizeLogo('data:image/png;base64,YQ==')).rejects.toThrow();
  });
});
