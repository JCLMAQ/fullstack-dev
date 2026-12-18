import { PrismaClientService } from '@db/prisma-client';
import { Test } from '@nestjs/testing';
import { LanguagesService } from './languages.service';

describe('LanguagesService', () => {
  let service: LanguagesService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [LanguagesService, { provide: PrismaClientService, useValue: {} }],
    }).compile();

    service = module.get(LanguagesService);
  });

  it('should be defined', () => {
    expect(service).toBeTruthy();
  });
});
