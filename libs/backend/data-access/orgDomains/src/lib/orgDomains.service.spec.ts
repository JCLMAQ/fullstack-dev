import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { OrgDomainsService } from './orgDomains.service';

describe('OrgDomainsService', () => {
  const create = jest.fn(async (data: object) => data);
  const include = jest.fn(() => ({ create }));
  const tx = { orm: { public: { OrgDomain: { include } } } };
  const transaction = jest.fn((run: (client: typeof tx) => Promise<object[]>) => run(tx));
  const data = ['first', 'second'].map(domainName => ({ domainName, extension: 'be', orgId: 'company' }));
  let service: OrgDomainsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [OrgDomainsService, { provide: PrismaClientService, useValue: { db: { transaction } } }],
    }).compile();
    service = module.get(OrgDomainsService);
  });

  it('creates domains in input order within one transaction including the organization', async () => {
    await expect(service.createMany(data)).resolves.toEqual(data);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(include).toHaveBeenCalledWith('org');
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('propagates a failed write to the transaction and stops the batch', async () => {
    create.mockRejectedValueOnce(new Error('failed insert'));
    await expect(service.createMany(data)).rejects.toBeInstanceOf(BadRequestException);
    expect(create).toHaveBeenCalledTimes(1);
  });
});
