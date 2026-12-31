import { ActiveUser, ActiveUserData } from '@be/common';
import { PrismaClientService } from '@db/prisma-client';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Put,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsObject,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import sharp from 'sharp';
import { ThemeColorsDto } from './authentication/dto/theme-preferences.dto';
import { CompanyAccess } from './authorization/company-access';

export class BrandingInput {
  @ValidateIf((_, value) => value !== null)
  @MaxLength(4 * Math.ceil((1024 * 1024) / 3) + 23)
  @Matches(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/)
  logo!: string | null;

  @ValidateIf((_, value) => value !== null)
  @IsObject()
  @ValidateNested()
  @Type(() => ThemeColorsDto)
  theme!: ThemeColorsDto | null;
}

export async function normalizeLogo(logo: string | null) {
  if (!logo) return null;
  const bytes = Buffer.from(logo.slice(logo.indexOf(',') + 1), 'base64');
  if (bytes.length > 1024 * 1024)
    throw new BadRequestException('Logo trop volumineux');
  try {
    const image = sharp(bytes, { limitInputPixels: 16000000 });
    const { format } = await image.metadata();
    if (!logo.startsWith('data:image/' + format + ';')) throw new Error();
    const result = await image
      .rotate()
      .resize(512, 256, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ lossless: true })
      .toBuffer();
    return 'data:image/webp;base64,' + result.toString('base64');
  } catch {
    throw new BadRequestException('Logo invalide');
  }
}

@Controller('companies')
export class CompanyBrandingController {
  constructor(private readonly prisma: PrismaClientService) {}

  @Get('mine')
  list(@ActiveUser() user: ActiveUserData) {
    const db = this.prisma.db;
    return db.query(
      db.raw.sql`
      SELECT c.id, COALESCE(c."tradeName", c."legalName") AS name
      FROM iam."Membership" m JOIN organization."Company" c ON c.id=m."companyId"
      WHERE m."userId"=${user.sub} AND c.status='ACTIVE' AND m.status='ACTIVE'
        AND m."validFrom" <= statement_timestamp()
        AND (m."validUntil" IS NULL OR m."validUntil" > statement_timestamp())
      ORDER BY name, c.id
    `
        .returnsRow({ id: 'pg/text@1', name: 'pg/text@1' })
        .build(),
    );
  }

  @Get(':companyId/branding')
  @CompanyAccess()
  async read(
    @ActiveUser() user: ActiveUserData,
    @Param('companyId') companyId: string,
  ) {
    const row = await this.prisma.db.orm.organization.CompanyBranding.where({
      companyId,
    }).first();
    return {
      logo: row?.logo ?? null,
      theme: row?.theme ?? null,
      canEdit:
        user.companyAccess?.permissions.includes('company.update') ?? false,
    };
  }

  @Put(':companyId/branding')
  @CompanyAccess({ permissions: ['company.update'] })
  async save(
    @ActiveUser() user: ActiveUserData,
    @Param('companyId') companyId: string,
    @Body() input: BrandingInput,
  ) {
    const logo = await normalizeLogo(input.logo);
    const theme = input.theme;
    await this.prisma.db.transaction(async (db) => {
      await db.execute(
        db.raw.sql`
        INSERT INTO organization."CompanyBranding" ("companyId", logo, theme)
        VALUES (${companyId}, NULLIF(${logo ?? ''}, ''), NULLIF(${JSON.stringify(theme)}, 'null')::json)
        ON CONFLICT ("companyId") DO UPDATE SET logo=excluded.logo, theme=excluded.theme
      `
          .affectedCount()
          .build(),
      );
      await db.orm.audit.AuditLog.create({
        companyId,
        actorId: user.sub,
        action: 'company.branding.update',
        success: true,
      });
    });
    return { logo, theme, canEdit: true };
  }
}
