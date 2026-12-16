/** Live Medplum tests: real network calls against a development Medplum project using synthetic data only. */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testRegex: '.*\\.live-spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json' }] },
  testTimeout: 60000,
  maxWorkers: 1,
};
