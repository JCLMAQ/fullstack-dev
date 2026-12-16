import nx from '@nx/eslint-plugin';
import baseConfig from '../../../../../eslint.config.mjs';

export default [
  { ignores: ['login/**', 'register/**'] },
  ...baseConfig,
  ...nx.configs['flat/angular'],
  ...nx.configs['flat/angular-template'],
];
