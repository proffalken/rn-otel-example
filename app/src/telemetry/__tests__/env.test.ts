import { rawEnvFromConfig } from '../env';

describe('rawEnvFromConfig', () => {
  it('reads the standard OTEL_* names from react-native-config', () => {
    expect(
      rawEnvFromConfig({
        OTEL_EXPORTER_OTLP_ENDPOINT: 'https://otlp.example.com',
        OTEL_EXPORTER_OTLP_HEADERS: 'Authorization=Bearer%20t',
        OTEL_SERVICE_NAME: 'rn-otel-example-app',
        OTEL_RESOURCE_ATTRIBUTES: 'deployment.environment.name=production',
        API_URL: 'https://api.example.com',
        OTEL_PROPAGATE_TRACE_ORIGINS: 'https://other.example.com',
      }),
    ).toEqual({
      otlpEndpoint: 'https://otlp.example.com',
      otlpHeaders: 'Authorization=Bearer%20t',
      serviceName: 'rn-otel-example-app',
      resourceAttributes: 'deployment.environment.name=production',
      apiUrl: 'https://api.example.com',
      propagateOrigins: 'https://other.example.com',
    });
  });

  it('turns telemetry off when the native config is empty', () => {
    // react-native-config returns {} when it cannot find BuildConfig.
    expect(rawEnvFromConfig({}).otlpEndpoint).toBeUndefined();
  });
});
