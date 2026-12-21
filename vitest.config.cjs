const { nodeLocale } = require('./tests/support/test-locale.cjs');

process.env.LANG = nodeLocale;
process.env.LC_ALL = nodeLocale;

module.exports = {
  test: {
    include: ['tests/unit/**/*.spec.mjs'],
    environment: 'node',
    reporters: 'default',
    maxWorkers: 2,
    // Editor tests mount the whole editor in jsdom, which can pass 5 s on a CI runner.
    testTimeout: 30_000,
  },
};
