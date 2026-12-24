const preset = require('./jest.preset.js');

module.exports = {
  ...preset,
  // Evaluate Nest's ESM graph before CommonJS dependencies such as nestjs-i18n require it.
  setupFiles: ['@nestjs/core'],
  // graphql-tag requires GraphQL synchronously while Jest links the Nest ESM graph.
  moduleNameMapper: {
    ...preset.moduleNameMapper,
    '^graphql$': require('node:path').join(__dirname, 'node_modules/graphql/index.js'),
  },
};
