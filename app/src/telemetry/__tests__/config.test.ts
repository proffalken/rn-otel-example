import { parseKeyValueList, parseTelemetryConfig } from '../config';

describe('parseKeyValueList', () => {
  it('parses the OTEL_* comma-separated key=value format', () => {
    expect(parseKeyValueList('a=1,b=two')).toEqual({ a: '1', b: 'two' });
  });

  it('trims whitespace and URL-decodes values, as the OTel spec requires', () => {
    expect(parseKeyValueList(' Authorization = Bearer%20abc , x=y%3Dz ')).toEqual({
      Authorization: 'Bearer abc',
      x: 'y=z',
    });
  });

  it('skips malformed entries instead of throwing', () => {
    expect(parseKeyValueList('novalue,=nokey,ok=1,')).toEqual({ ok: '1' });
  });

  it('returns an empty object for undefined or empty input', () => {
    expect(parseKeyValueList(undefined)).toEqual({});
    expect(parseKeyValueList('')).toEqual({});
  });
});

describe('parseTelemetryConfig', () => {
  it('is disabled when no OTLP endpoint is set', () => {
    const cfg = parseTelemetryConfig({});
    expect(cfg.enabled).toBe(false);
  });

  it('is enabled and normalises the endpoint when one is set', () => {
    const cfg = parseTelemetryConfig({ otlpEndpoint: 'https://otel.example.com:4318/' });
    expect(cfg.enabled).toBe(true);
    expect(cfg.endpoint).toBe('https://otel.example.com:4318');
    expect(cfg.tracesUrl).toBe('https://otel.example.com:4318/v1/traces');
    expect(cfg.metricsUrl).toBe('https://otel.example.com:4318/v1/metrics');
    expect(cfg.logsUrl).toBe('https://otel.example.com:4318/v1/logs');
  });

  it('defaults service.name to rn-otel-example-app', () => {
    expect(parseTelemetryConfig({}).serviceName).toBe('rn-otel-example-app');
    expect(parseTelemetryConfig({ serviceName: 'custom' }).serviceName).toBe('custom');
  });

  it('parses export headers and resource attributes', () => {
    const cfg = parseTelemetryConfig({
      otlpEndpoint: 'https://otel.example.com',
      otlpHeaders: 'Authorization=Bearer%20t,Dash0-Dataset=my-dataset',
      resourceAttributes: 'deployment.environment.name=dev',
    });
    expect(cfg.headers).toEqual({ Authorization: 'Bearer t', 'Dash0-Dataset': 'my-dataset' });
    expect(cfg.resourceAttributes).toEqual({ 'deployment.environment.name': 'dev' });
  });

  it('only propagates trace context to the API origin by default', () => {
    const cfg = parseTelemetryConfig({ apiUrl: 'https://api.example.com/some/path' });
    expect(cfg.propagateTraceHeaderOrigins).toEqual(['https://api.example.com']);
  });

  it('adds extra propagation origins when configured', () => {
    const cfg = parseTelemetryConfig({
      apiUrl: 'https://api.example.com',
      propagateOrigins: 'https://other.example.com, https://third.example.com/x',
    });
    expect(cfg.propagateTraceHeaderOrigins).toEqual([
      'https://api.example.com',
      'https://other.example.com',
      'https://third.example.com',
    ]);
  });

  it('treats an invalid endpoint URL as disabled rather than crashing the app', () => {
    const cfg = parseTelemetryConfig({ otlpEndpoint: 'not a url' });
    expect(cfg.enabled).toBe(false);
  });
});
