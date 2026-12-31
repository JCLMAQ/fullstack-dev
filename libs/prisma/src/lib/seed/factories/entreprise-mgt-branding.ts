import sharp from 'sharp';
import type { SeedNamespaces } from '../seed-orm';

// Tracés locaux sur une grille de 64 unités, sans police ni ressource distante.
const designs = {
  'DEMO-THEBEST': {
    baseId: 'purple',
    light: '#6630a3',
    dark: '#dfbdff',
    path: 'M32 8 39 24 56 26 43 38 47 55 32 46 17 55 21 38 8 26 25 24Z',
  },
  'DEMO-THEONE': {
    baseId: 'red',
    light: '#aa2049',
    dark: '#ffb2c4',
    path: 'M18 22 31 11H39V44H49V53H16V44H28V25L22 30Z',
  },
  'DEMO-TECHCORP': {
    baseId: 'blue',
    light: '#124db5',
    dark: '#accaff',
    path: 'M9 12H55V22H9ZM27 26H37V54H27ZM9 26H22V35H9ZM42 26H55V35H42Z',
  },
  'DEMO-INNOVATELABS': {
    baseId: 'green',
    light: '#006651',
    dark: '#78e5be',
    path: 'M21 10H43V16H40V28L54 49Q57 55 49 55H15Q7 55 10 49L24 28V16H21ZM30 16V30L24 39H40L34 30V16Z',
  },
  'DEMO-FUTUREWORKS': {
    baseId: 'orange',
    light: '#a43e05',
    dark: '#ffba8d',
    path: 'M8 13H21L37 32 21 51H8L24 32ZM29 13H42L58 32 42 51H29L45 32Z',
  },
};

export async function seedCompanyBranding(
  orm: SeedNamespaces,
  company: { id: string; code: string },
) {
  const { id: companyId, code } = company;
  if (!Object.prototype.hasOwnProperty.call(designs, code)) return false;
  const branding = orm.organization.CompanyBranding;
  // Une ligne vide représente aussi un choix explicite de l’administrateur.
  if (await branding.where({ companyId }).select('companyId').first())
    return false;
  const { baseId, light, dark, path } = designs[code as keyof typeof designs];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 64 64">
    <rect width="64" height="64" rx="14" fill="white"/>
    <path d="${path}" fill="${light}" fill-rule="evenodd"/>
  </svg>`;
  const image = await sharp(Buffer.from(svg))
    .webp({ lossless: true })
    .toBuffer();
  const theme = {
    color: 'easy',
    light: {
      baseId,
      primary: light,
      primaryLight: '#ffffff',
      primaryDark: '#18202a',
      ripple: light + '1e',
      background: '#f8fafc',
      error: '#ba1a1a',
    },
    dark: {
      baseId,
      primary: dark,
      primaryLight: '#14202c',
      primaryDark: '#edf2f7',
      ripple: dark + '1e',
      background: '#10151c',
      error: '#ffb4ab',
    },
  };
  await branding.create({
    companyId,
    logo: 'data:image/webp;base64,' + image.toString('base64'),
    theme,
  });
  return true;
}
