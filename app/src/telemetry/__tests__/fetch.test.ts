import { SpanKind, SpanStatusCode, trace, ROOT_CONTEXT } from '@opentelemetry/api';
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from '@opentelemetry/sdk-trace';
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics';
import { createTracedFetch } from '../fetch';

function setup(fetchImpl: jest.Mock) {
  const exporter = new InMemorySpanExporter();
  const tracerProvider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] });
  const metricExporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
  const reader = new PeriodicExportingMetricReader({
    exporter: metricExporter,
    exportIntervalMillis: 60_000,
  });
  const meterProvider = new MeterProvider({ readers: [reader] });
  const tracedFetch = createTracedFetch({
    tracer: tracerProvider.getTracer('test'),
    meter: meterProvider.getMeter('test'),
    propagateTraceHeaderOrigins: ['https://api.example.com'],
    fetchImpl,
  });
  return { exporter, tracerProvider, tracedFetch, reader, metricExporter };
}

const ok = (status = 200) =>
  jest.fn().mockResolvedValue({ status, ok: status < 400 } as Response);

describe('createTracedFetch', () => {
  it('creates a CLIENT span following HTTP semantic conventions', async () => {
    const fetchImpl = ok(200);
    const { exporter, tracedFetch } = setup(fetchImpl);

    await tracedFetch('https://api.example.com:8443/api/v1/components/abc?q=x', {
      method: 'get',
      urlTemplate: '/api/v1/components/{id}',
    });

    const [span] = exporter.getFinishedSpans();
    expect(span.name).toBe('GET /api/v1/components/{id}');
    expect(span.kind).toBe(SpanKind.CLIENT);
    expect(span.attributes).toMatchObject({
      'http.request.method': 'GET',
      'url.full': 'https://api.example.com:8443/api/v1/components/abc?q=x',
      'url.template': '/api/v1/components/{id}',
      'server.address': 'api.example.com',
      'server.port': 8443,
      'http.response.status_code': 200,
    });
    expect(span.status.code).toBe(SpanStatusCode.UNSET);
  });

  it('names the span with just the method when no template is given', async () => {
    const { exporter, tracedFetch } = setup(ok());
    await tracedFetch('https://api.example.com/x');
    expect(exporter.getFinishedSpans()[0].name).toBe('GET');
    expect(exporter.getFinishedSpans()[0].attributes['server.port']).toBe(443);
  });

  it('injects a W3C traceparent header for allowed origins', async () => {
    const fetchImpl = ok();
    const { exporter, tracedFetch } = setup(fetchImpl);

    await tracedFetch('https://api.example.com/x', { headers: { 'X-Existing': '1' } });

    const headers = fetchImpl.mock.calls[0][1].headers as Record<string, string>;
    const span = exporter.getFinishedSpans()[0];
    expect(headers['X-Existing']).toBe('1');
    expect(headers.traceparent).toBe(
      `00-${span.spanContext().traceId}-${span.spanContext().spanId}-01`,
    );
  });

  it('does NOT send traceparent to third-party origins', async () => {
    const fetchImpl = ok();
    const { tracedFetch } = setup(fetchImpl);

    await tracedFetch('https://auth.example.com/v1/client');

    const headers = fetchImpl.mock.calls[0][1].headers as Record<string, string>;
    expect(headers.traceparent).toBeUndefined();
  });

  it('marks 4xx and 5xx responses as errors on client spans', async () => {
    const { exporter, tracedFetch } = setup(ok(404));
    await tracedFetch('https://api.example.com/missing');
    const span = exporter.getFinishedSpans()[0];
    expect(span.status.code).toBe(SpanStatusCode.ERROR);
    expect(span.attributes['error.type']).toBe('404');
  });

  it('records network failures, ends the span, and rethrows', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    const { exporter, tracedFetch } = setup(fetchImpl);

    await expect(tracedFetch('https://api.example.com/x')).rejects.toThrow('Network request failed');

    const span = exporter.getFinishedSpans()[0];
    expect(span.status.code).toBe(SpanStatusCode.ERROR);
    expect(span.attributes['error.type']).toBe('TypeError');
    expect(span.events.map((e) => e.name)).toContain('exception');
  });

  it('parents the span to an explicitly passed context (no async context in RN)', async () => {
    const { exporter, tracerProvider, tracedFetch } = setup(ok());
    const parent = tracerProvider.getTracer('test').startSpan('tap save', {}, ROOT_CONTEXT);
    const parentCtx = trace.setSpan(ROOT_CONTEXT, parent);

    await tracedFetch('https://api.example.com/x', { parentContext: parentCtx });
    parent.end();

    const [child] = exporter.getFinishedSpans();
    expect(child.spanContext().traceId).toBe(parent.spanContext().traceId);
    expect(child.parentSpanContext?.spanId).toBe(parent.spanContext().spanId);
  });

  it('records the http.client.request.duration histogram', async () => {
    const { tracedFetch, reader, metricExporter } = setup(ok(201));
    await tracedFetch('https://api.example.com/x', { method: 'POST', urlTemplate: '/x' });

    await reader.forceFlush();
    const metrics = metricExporter.getMetrics().flatMap((rm) =>
      rm.scopeMetrics.flatMap((sm) => sm.metrics),
    );
    const duration = metrics.find((m) => m.descriptor.name === 'http.client.request.duration');
    expect(duration).toBeDefined();
    expect(duration!.descriptor.unit).toBe('s');
    expect(duration!.dataPoints[0].attributes).toMatchObject({
      'http.request.method': 'POST',
      'http.response.status_code': 201,
      'server.address': 'api.example.com',
      'url.template': '/x',
    });
  });
});
