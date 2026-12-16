import { InjectionToken } from '@angular/core';
import type { Environment } from '@fe/models';

export const ENVIRONMENT_TOKEN = new InjectionToken<Environment>('Environment');
