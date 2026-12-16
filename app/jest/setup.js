/* eslint-env jest */
// react-native-config reads a native module that Jest does not have. An empty
// config is what the library returns when BuildConfig is missing: telemetry off.
jest.mock('react-native-config', () => ({ __esModule: true, default: {}, Config: {} }));
// The library's own mock, so SafeAreaProvider renders its children in tests.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
