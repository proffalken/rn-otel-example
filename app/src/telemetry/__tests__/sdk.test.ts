import { SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';
import { InMemoryLogRecordExporter } from '@opentelemetry/sdk-logs';
import { AggregationTemporality, InMemoryMetricExporter } from '@opentelemetry/sdk-metrics';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';

import { parseTelemetryConfig } from '../config';
import { startTelemetry, type Telemetry } from '../sdk';

const enabledConfig = parseTelemetryConfig({
  otlpEndpoint: 'https://otel.example.com',
  resourceAttributes: 'deployment.environment.name=test',
  apiUrl: 'https://api.example.com',
});

function start(overrides: Partial<Parameters<typeof startTelemetry>[0]> = {}) {
  const spans = new InMemorySpanExporter();
  const logs = new InMemoryLogRecordExporter();
  const metrics = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
  const telemetry = startTelemetry({
    config: enabledConfig,
    serviceVersion: '1.2.3',
    resourceAttributes: { 'device.model.name': 'Pixel 9', 'os.name': 'Android' },
    exporters: { spans, logs, metrics },
    batch: false,
    ...overrides,
  });
  return { telemetry, spans, logs, metrics };
}

let current: Telemetry | undefined;
afterEach(async () => {
  await current?.shutdown();
  current = undefined;
});

describe('startTelemetry', () => {
  it('returns a disabled, no-op instance when no endpoint is configured', async () => {
    const telemetry = startTelemetry({
      config: parseTelemetryConfig({}),
      serviceVersion: '1.0.0',
      resourceAttributes: {},
    });
    current = telemetry;
    expect(telemetry.enabled).toBe(false);
    const span = telemetry.tracer.startSpan('x');
    expect(span.isRecording()).toBe(false);
    span.end();
    await expect(telemetry.flush()).resolves.toBeUndefined();
  });

  it('builds the resource from config, version and device attributes', async () => {
    const { telemetry, spans } = start();
    current = telemetry;
    telemetry.tracer.startSpan('x').end();
    await telemetry.flush();

    const attrs = spans.getFinishedSpans()[0].resource.attributes;
    expect(attrs).toMatchObject({
      'service.name': 'rn-otel-example-app',
      'service.version': '1.2.3',
      'deployment.environment.name': 'test',
      'device.model.name': 'Pixel 9',
      'os.name': 'Android',
      'telemetry.sdk.language': 'webjs',
    });
  });

  it('stamps session, screen and org attributes on spans and logs', async () => {
    const { telemetry, spans, logs } = start({ getSessionId: () => 'native-session-1' });
    current = telemetry;
    telemetry.attributes.set('app.screen.name', '/components');
    telemetry.attributes.set('app.org.id', 'org_123');

    telemetry.tracer.startSpan('x').end();
    telemetry.logger.emit({ eventName: 'app.test', body: 'hi' });
    await telemetry.flush();

    const expected = {
      'session.id': 'native-session-1',
      'app.screen.name': '/components',
      'app.org.id': 'org_123',
    };
    expect(spans.getFinishedSpans()[0].attributes).toMatchObject(expected);
    expect(logs.getFinishedLogRecords()[0].attributes).toMatchObject(expected);
  });

  it('removes a dynamic attribute when it is set to undefined', async () => {
    const { telemetry, spans } = start();
    current = telemetry;
    telemetry.attributes.set('app.org.id', 'org_123');
    telemetry.attributes.set('app.org.id', undefined);
    telemetry.tracer.startSpan('x').end();
    await telemetry.flush();
    expect(spans.getFinishedSpans()[0].attributes['app.org.id']).toBeUndefined();
  });

  it('falls back to a JS-generated session id when native is unavailable', async () => {
    const { telemetry, spans } = start({ getSessionId: () => undefined });
    current = telemetry;
    telemetry.tracer.startSpan('x').end();
    await telemetry.flush();
    expect(spans.getFinishedSpans()[0].attributes['session.id']).toMatch(/^[0-9a-f]{32}$/);
  });

  it('exports metrics through the configured meter provider on flush', async () => {
    const { telemetry, metrics } = start();
    current = telemetry;
    telemetry.meter.createCounter('app.test.counter').add(2);
    await telemetry.flush();
    const names = metrics
      .getMetrics()
      .flatMap((rm) => rm.scopeMetrics.flatMap((sm) => sm.metrics.map((m) => m.descriptor.name)));
    expect(names).toContain('app.test.counter');
  });
});

describe('telemetry.trackAction', () => {
  it('wraps a user action in an INTERNAL span and passes its context to children', async () => {
    const { telemetry, spans } = start();
    current = telemetry;

    const result = await telemetry.trackAction('component.adjust_quantity', async (ctx) => {
      telemetry.tracer.startSpan('child', {}, ctx).end();
      return 42;
    }, { 'app.component.id': 'c1' });
    await telemetry.flush();

    expect(result).toBe(42);
    const finished = spans.getFinishedSpans();
    const action = finished.find((s) => s.name === 'component.adjust_quantity')!;
    const child = finished.find((s) => s.name === 'child')!;
    expect(action.kind).toBe(SpanKind.INTERNAL);
    expect(action.attributes['app.component.id']).toBe('c1');
    expect(child.parentSpanContext?.spanId).toBe(action.spanContext().spanId);
  });

  it('records the error, ends the span and rethrows when the action fails', async () => {
    const { telemetry, spans } = start();
    current = telemetry;

    await expect(
      telemetry.trackAction('boom', async () => {
        throw new Error('nope');
      }),
    ).rejects.toThrow('nope');
    await telemetry.flush();

    const span = spans.getFinishedSpans()[0];
    expect(span.status.code).toBe(SpanStatusCode.ERROR);
    expect(span.attributes['error.type']).toBe('Error');
  });
});

describe('telemetry.installGlobalErrorHandler', () => {
  it('logs uncaught JS errors with exception attributes, flushes, then chains', async () => {
    const { telemetry, logs } = start();
    current = telemetry;
    const previous = jest.fn();
    let installed: ((e: Error, isFatal?: boolean) => void) | undefined;
    const errorUtils = {
      getGlobalHandler: () => previous,
      setGlobalHandler: (h: (e: Error, isFatal?: boolean) => void) => {
        installed = h;
      },
    };

    telemetry.installGlobalErrorHandler(errorUtils);
    const err = new RangeError('bad index');
    installed!(err, true);
    await telemetry.flush();

    const [record] = logs.getFinishedLogRecords();
    expect(record.eventName).toBe('app.jserror');
    expect(record.severityText).toBe('FATAL');
    expect(record.attributes).toMatchObject({
      'exception.type': 'RangeError',
      'exception.message': 'bad index',
    });
    expect(String(record.attributes['exception.stacktrace'])).toContain('RangeError');
    expect(previous).toHaveBeenCalledWith(err, true);
  });
});

describe('telemetry.flushOnBackground', () => {
  it('flushes all signals when the app moves to the background', async () => {
    const { telemetry } = start();
    current = telemetry;
    const flush = jest.spyOn(telemetry, 'flush');
    let listener: ((s: string) => void) | undefined;
    const appState = {
      addEventListener: (_: 'change', l: (s: string) => void) => {
        listener = l;
        return { remove: jest.fn() };
      },
    };

    telemetry.flushOnBackground(appState);
    listener!('active');
    expect(flush).not.toHaveBeenCalled();
    listener!('background');
    expect(flush).toHaveBeenCalledTimes(1);
  });
});

it('does not touch the global tracer provider unless asked to', () => {
  const { telemetry } = start();
  current = telemetry;
  expect(trace.getTracer('x').startSpan('y').isRecording()).toBe(false);
});
