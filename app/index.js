/**
 * @format
 */

// Telemetry first: it installs the global error handler before app code runs.
import './src/telemetry';

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

AppRegistry.registerComponent(appName, () => App);
