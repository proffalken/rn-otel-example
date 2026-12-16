module.exports = {
  preset: '@react-native/jest-preset',
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  setupFiles: ['<rootDir>/jest/setup.js'],
  // Resolve OpenTelemetry's #platform imports to the browser build, as Metro does.
  resolver: '<rootDir>/jest/resolver.js',
};
