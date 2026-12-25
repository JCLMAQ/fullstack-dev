import { jest } from '@jest/globals';
import { PrismaClientService } from '@db/prisma-client';
import { generateSecret, generate } from 'otplib';
import { Test, TestingModule } from '@nestjs/testing';
import { OtpAuthenticationService } from './otp-authentication.service';

describe('OtpAuthenticationService', () => {
  let service: OtpAuthenticationService;

  const updateAndCount =
    jest.fn<(data: { lastTotpStep: number }) => Promise<number>>();
  const where = jest.fn(() => ({ updateAndCount }));

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OtpAuthenticationService,
        {
          provide: PrismaClientService,
          useValue: { db: { orm: { public: { User: { where } } } } },
        },
      ],
    })
      .useMocker(() => ({}))
      .compile();

    service = module.get<OtpAuthenticationService>(OtpAuthenticationService);
  });

  it('consumes a valid time step once, including concurrent attempts', async () => {
    const tfaSecret = generateSecret();
    const user = { id: 'owner', authVersion: 1, tfaSecret, lastTotpStep: null };
    const code = await generate({ secret: tfaSecret });
    updateAndCount.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    expect(await service.consumeCode(code, user)).toBe(true);
    expect(await service.consumeCode(code, user)).toBe(false);
    expect(where).toHaveBeenCalledWith({
      id: user.id,
      authVersion: 1,
      lastTotpStep: null,
      isTfaEnable: true,
    });
    const { lastTotpStep } = updateAndCount.mock.calls[0][0];
    expect(await service.consumeCode(code, { ...user, lastTotpStep })).toBe(
      false,
    );
    expect(await service.consumeCode('invalid', user)).toBe(false);
    expect(updateAndCount).toHaveBeenCalledTimes(2);
  });
});
