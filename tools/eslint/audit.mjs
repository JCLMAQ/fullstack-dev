import tseslint from 'typescript-eslint';
import { frontendRules } from './index.mjs';

export default [
  { ...frontendRules, languageOptions: { parser: tseslint.parser } },
];
