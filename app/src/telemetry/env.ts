/**
 * Maps react-native-config's values (read from `.env` at build time, and also
 * compiled into Android's BuildConfig for the native agent) onto the
 * telemetry config. Plain OTEL_* names: no bundler prefix is needed.
 */
import type { RawTelemetryEnv } from './config';

export type NativeConfig = Record<string, string | undefined>;

export function rawEnvFromConfig(config: NativeConfig): RawTelemetryEnv {
  return {
    otlpEndpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT,
    otlpHeaders: config.OTEL_EXPORTER_OTLP_HEADERS,
    serviceName: config.OTEL_SERVICE_NAME,
    resourceAttributes: config.OTEL_RESOURCE_ATTRIBUTES,
    apiUrl: config.API_URL,
    propagateOrigins: config.OTEL_PROPAGATE_TRACE_ORIGINS,
  };
}
