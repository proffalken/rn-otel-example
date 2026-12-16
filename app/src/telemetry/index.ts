/**
 * App-wide telemetry singleton for a bare React Native app. index.js imports
 * this before registering the app, so the error handler is in place first.
 */
import { AppState, Platform } from 'react-native';
import Config from 'react-native-config';

import NativeOtelSession from '../specs/NativeOtelSession';
import { parseTelemetryConfig } from './config';
import { rawEnvFromConfig } from './env';
import { createTracedFetch } from './fetch';
import { deviceInfoFromPlatform } from './platform';
import { buildResourceAttributes } from './resource';
import { startTelemetry } from './sdk';

// react-native-config reads .env at build time; the same values are compiled
// into BuildConfig for the native agent in MainApplication.
export const telemetryConfig = parseTelemetryConfig(rawEnvFromConfig(Config));

export const telemetry = startTelemetry({
  config: telemetryConfig,
  serviceVersion: NativeOtelSession?.getAppVersion() ?? '0.0.0',
  resourceAttributes: buildResourceAttributes(deviceInfoFromPlatform(Platform), {
    nativeApplicationVersion: NativeOtelSession?.getAppVersion() ?? null,
    nativeBuildVersion: NativeOtelSession?.getBuildNumber() ?? null,
    applicationId: null,
  }),
  // Share the native agent's session so JS and native data line up.
  getSessionId: () => NativeOtelSession?.getSessionId() ?? undefined,
});

if (telemetry.enabled) {
  telemetry.registerGlobals();
  telemetry.installGlobalErrorHandler(ErrorUtils);
  telemetry.flushOnBackground(AppState);
}

export const tracedFetch = createTracedFetch({
  tracer: telemetry.tracer,
  meter: telemetry.meter,
  propagateTraceHeaderOrigins: telemetryConfig.propagateTraceHeaderOrigins,
});

export const apiUrl = Config.API_URL ?? '';
