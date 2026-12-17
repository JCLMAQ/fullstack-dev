import { layoutTestProviders } from '../../../layout-test-providers';
import { TestBed } from '@angular/core/testing';

import { DictionaryService } from './dictionary-service';

describe('DictionaryService', () => {
  let service: DictionaryService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...layoutTestProviders] });
    service = TestBed.inject(DictionaryService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
