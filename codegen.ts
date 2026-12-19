import type { CodegenConfig } from '@graphql-codegen/cli';

const outputs = [
  'libs/frontend/features/post/src/lib/services/posts',
  'libs/frontend/features/dictionary/data-access/src/lib/dictionary/services/dictionary',
  'libs/frontend/core/services/src/lib/organizations/viewer',
];

export default {
  schema: 'schema.graphql',
  generates: Object.fromEntries(
    outputs.map((path) => [
      path + '.generated.ts',
      {
        documents: path + '.graphql',
        plugins: ['typescript-operations', 'typed-document-node'],
        config: {
          enumsAsTypes: true,
          useTypeImports: true,
          scalars: { DateTime: 'string' },
        },
      },
    ]),
  ),
} satisfies CodegenConfig;
