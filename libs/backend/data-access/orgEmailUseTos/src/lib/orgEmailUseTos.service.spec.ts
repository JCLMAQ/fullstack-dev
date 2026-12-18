import { PrismaClientService } from '@db/prisma-client';
import { Test } from '@nestjs/testing';
import { OrgEmailUseTosService } from './orgEmailUseTos.service';

describe('OrgEmailUseTosService', () => {
  let service: OrgEmailUseTosService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [OrgEmailUseTosService, { provide: PrismaClientService, useValue: {} }],
    }).compile();

    service = module.get(OrgEmailUseTosService);
  });

  it('should be defined', () => {
    expect(service).toBeTruthy();
  });
});
