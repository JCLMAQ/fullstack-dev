import nx from '@nx/eslint-plugin';

import { frontendRules } from './tools/eslint/index.mjs';

export default [
  { ...frontendRules, basePath: import.meta.dirname },
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    ignores: ['**/dist', 'libs/prisma/src/lib/generated/contract/contract.d.ts'],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: ['^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$'],
          depConstraints: [
            {
              sourceTag: 'scope:frontend',
              onlyDependOnLibsWithTags: ['scope:frontend', 'scope:shared'],
            },
            {
              allSourceTags: ['scope:frontend', 'type:ui'],
              notDependOnLibsWithTags: ['type:feature', 'type:composition'],
            },
            {
              allSourceTags: ['scope:frontend', 'type:data-access'],
              notDependOnLibsWithTags: ['type:ui', 'type:feature', 'type:composition', 'type:state'],
            },
            {
              allSourceTags: ['scope:frontend', 'type:state'],
              notDependOnLibsWithTags: ['type:ui', 'type:feature', 'type:composition'],
            },
            {
              allSourceTags: ['scope:frontend', 'type:utility'],
              notDependOnLibsWithTags: ['type:ui', 'type:feature', 'type:composition', 'type:state'],
            },
            {
              sourceTag: '*',
              onlyDependOnLibsWithTags: ['*'],
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.cts',
      '**/*.mts',
      '**/*.js',
      '**/*.jsx',
      '**/*.cjs',
      '**/*.mjs',
    ],
    // Override or add rules here
    rules: {

    },

  },
  {
    basePath: import.meta.dirname,
    files: ['libs/frontend/**/src/**/*.ts', 'apps/frontend/**/src/**/*.ts'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  // Intégration des règles @ngrx/signals (flat config)
  {
    files: ["**/*.ts", "**/*.tsx"],
    plugins: {
      '@ngrx': (await import('@ngrx/eslint-plugin')).default ?? (await import('@ngrx/eslint-plugin')),
    },
    rules: {
      '@ngrx/enforce-type-call': 'error',
      '@ngrx/prefer-protected-state': 'error',
      '@ngrx/signal-store-feature-should-use-generic-type': 'error',
      '@ngrx/signal-state-no-arrays-at-root-level': 'error',
      '@ngrx/with-state-no-arrays-at-root-level': 'error'
  },
}
];
