const nxPreset = require('@nx/jest/preset').default;

module.exports = {
  ...nxPreset,
  extensionsToTreatAsEsm: ['.ts'],
  // graphql-tag requires GraphQL synchronously while Jest links the ESM graph.
  moduleNameMapper: {
    ...nxPreset.moduleNameMapper,
    '^graphql$': require('node:path').join(__dirname, 'node_modules/graphql/index.js'),
  },
  testEnvironmentOptions: {},
};
