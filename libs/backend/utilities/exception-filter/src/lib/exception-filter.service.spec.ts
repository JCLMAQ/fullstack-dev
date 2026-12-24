import { Test } from '@nestjs/testing';
import { AllExceptionsFilter } from './exception-filter.service';

describe('AllExceptionsFilter', () => {
  let service: AllExceptionsFilter;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [AllExceptionsFilter],
    }).compile();

    service = module.get(AllExceptionsFilter);
  });

  it('should be defined', () => {
    expect(service).toBeTruthy();
  });
});
