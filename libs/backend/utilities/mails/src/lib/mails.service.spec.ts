import { PrismaClientService } from '@db/prisma-client';
import { ConfigService } from '@nestjs/config';
import { jest } from '@jest/globals';
import { DbConfigService } from '@be/db-config';
import { I18nService } from 'nestjs-i18n';
import { Test } from '@nestjs/testing';
import { MailsService } from './mails.service';

describe('MailsService', () => {
  let service: MailsService;

  const first = jest.fn<() => Promise<object | null>>();
  const where = jest.fn(() => ({ first }));
  const db = { orm: { public: { AppEmailDomain: { where } } } };

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        MailsService,
        { provide: PrismaClientService, useValue: { db } },
        { provide: ConfigService, useValue: { get: () => 'fallback' } },
        { provide: DbConfigService, useValue: {} },
        { provide: I18nService, useValue: {} },
      ],
    }).compile();

    service = module.get(MailsService);
  });

  it('looks up the requested email domain through the injected client', async () => {
    const domain = { domain: 'example.org' };
    first.mockResolvedValueOnce(domain);
    await expect(service.findOneUniqueEmailDomain(domain)).resolves.toEqual(domain);
    expect(where).toHaveBeenCalledWith(domain);
  });
});
