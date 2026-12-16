/**
 * OpenTelemetry JS bootstrap for React Native.
 *
 * Wires up traces, metrics and logs with OTLP/HTTP (JSON) exporters, plus the
 * pieces React Native needs that the web/node SDKs do not give you:
 *  - dynamic attributes (session, screen, org) stamped on every span/log,
 *  - explicit context passing for user actions (no async context in RN),
 *  - a global JS error handler that logs crashes and flushes before dying,
 *  - flushing when the app is backgrounded (Android may kill it any time after).
 */
import {
  type Attributes,
  type Context,
  type Meter,
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  type Tracer,
  context as otelContext,
  createNoopMeter,
  metrics as otelMetrics,
  propagation,
  trace,
} from '@opentelemetry/api';
import { type Logger, SeverityNumber, createNoopLogger, logs as otelLogs } from '@opentelemetry/api-logs';
import { CompositePropagator, W3CBaggagePropagator, W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { defaultResource, resourceFromAttributes } from '@opentelemetry/resources';
import {
  BatchLogRecordProcessor,
  type LogRecordExporter,
  type LogRecordProcessor,
  LoggerProvider,
  type ReadWriteLogRecord,
  SimpleLogRecordProcessor,
} from '@opentelemetry/sdk-logs';
import {
  MeterProvider,
  PeriodicExportingMetricReader,
  type PushMetricExporter,
} from '@opentelemetry/sdk-metrics';
import {
  BatchSpanProcessor,
  type Span,
  type SpanExporter,
  type SpanProcessor,
  SimpleSpanProcessor,
  StackContextManager,
  TracerProvider,
} from '@opentelemetry/sdk-trace';

import type { TelemetryConfig } from './config';
import {
  ATTR_ERROR_TYPE,
  ATTR_EXCEPTION_MESSAGE,
  ATTR_EXCEPTION_STACKTRACE,
  ATTR_EXCEPTION_TYPE,
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
  ATTR_SESSION_ID,
} from './semconv';

export const INSTRUMENTATION_SCOPE = 'rn-otel-example';

/** Mutable attributes applied to every span and log record at creation time. */
export class DynamicAttributes {
  private values = new Map<string, string>();

  set(key: string, value: string | undefined): void {
    if (value === undefined || value === '') this.values.delete(key);
    else this.values.set(key, value);
  }

  get(key: string): string | undefined {
    return this.values.get(key);
  }

  snapshot(): Record<string, string> {
    return Object.fromEntries(this.values);
  }
}

class DynamicAttributesSpanProcessor implements SpanProcessor {
  constructor(private readonly attrs: () => Attributes) {}
  onStart(span: Span): void {
    span.setAttributes(this.attrs());
  }
  onEnd(): void {}
  forceFlush(): Promise<void> {
    return Promise.resolve();
  }
  shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

class DynamicAttributesLogProcessor implements LogRecordProcessor {
  constructor(private readonly attrs: () => Attributes) {}
  onEmit(record: ReadWriteLogRecord): void {
    record.setAttributes(this.attrs());
  }
  forceFlush(): Promise<void> {
    return Promise.resolve();
  }
  shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

function randomHex(bytes: number): string {
  let out = '';
  for (let i = 0; i < bytes; i++) {
    out += Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, '0');
  }
  return out;
}

export interface ErrorUtilsLike {
  getGlobalHandler(): (error: Error, isFatal?: boolean) => void;
  setGlobalHandler(handler: (error: Error, isFatal?: boolean) => void): void;
}

export interface AppStateLike {
  addEventListener(type: 'change', listener: (state: string) => void): { remove(): void };
}

export interface StartTelemetryOptions {
  config: TelemetryConfig;
  serviceVersion: string;
  /** Device/OS/app attributes for the resource (see resource.ts). */
  resourceAttributes: Attributes;
  /**
   * Session id source; the native Android agent's session when available so
   * JS and native telemetry share one `session.id`. Falls back to a JS id.
   */
  getSessionId?: () => string | undefined;
  /** Inject exporters (tests); defaults to OTLP/HTTP from `config`. */
  exporters?: { spans?: SpanExporter; metrics?: PushMetricExporter; logs?: LogRecordExporter };
  /** Batch exports (default). Tests use `false` for synchronous assertions. */
  batch?: boolean;
  metricExportIntervalMillis?: number;
}

export interface Telemetry {
  enabled: boolean;
  tracer: Tracer;
  meter: Meter;
  logger: Logger;
  attributes: DynamicAttributes;
  /** Run `fn` inside an INTERNAL span; `fn` receives the context to parent child work. */
  trackAction<T>(name: string, fn: (ctx: Context) => Promise<T>, attributes?: Attributes): Promise<T>;
  installGlobalErrorHandler(errorUtils: ErrorUtilsLike): void;
  flushOnBackground(appState: AppStateLike): { remove(): void };
  /** Register providers as the OTel API globals, for third-party instrumentation. */
  registerGlobals(): void;
  flush(): Promise<void>;
  shutdown(): Promise<void>;
}

export function startTelemetry(opts: StartTelemetryOptions): Telemetry {
  const attributes = new DynamicAttributes();
  const injected = opts.exporters ?? {};
  const enabled = opts.config.enabled || Object.keys(injected).length > 0;

  const fallbackSessionId = randomHex(16);
  const dynamicAttrs = (): Attributes => ({
    [ATTR_SESSION_ID]: opts.getSessionId?.() || fallbackSessionId,
    ...attributes.snapshot(),
  });

  if (!enabled) {
    return buildTelemetry({
      enabled: false,
      attributes,
      tracer: trace.getTracerProvider().getTracer(INSTRUMENTATION_SCOPE),
      meter: createNoopMeter(),
      logger: createNoopLogger(),
      flush: () => Promise.resolve(),
      shutdown: () => Promise.resolve(),
      registerGlobals: () => {},
    });
  }

  const resource = defaultResource().merge(
    resourceFromAttributes({
      ...opts.config.resourceAttributes,
      ...opts.resourceAttributes,
      [ATTR_SERVICE_NAME]: opts.config.serviceName,
      [ATTR_SERVICE_VERSION]: opts.serviceVersion,
    }),
  );
  const batch = opts.batch ?? true;
  const { headers } = opts.config;

  const spanExporter =
    injected.spans ?? new OTLPTraceExporter({ url: opts.config.tracesUrl, headers });
  const logExporter = injected.logs ?? new OTLPLogExporter({ url: opts.config.logsUrl, headers });
  const metricExporter =
    injected.metrics ?? new OTLPMetricExporter({ url: opts.config.metricsUrl, headers });

  const tracerProvider = new TracerProvider({
    resource,
    spanProcessors: [
      // Dynamic attributes first, so the exporting processor sees them.
      new DynamicAttributesSpanProcessor(dynamicAttrs),
      batch
        ? new BatchSpanProcessor({ exporter: spanExporter, scheduledDelayMillis: 5_000 })
        : new SimpleSpanProcessor({ exporter: spanExporter }),
    ],
  });

  const loggerProvider = new LoggerProvider({
    resource,
    processors: [
      new DynamicAttributesLogProcessor(dynamicAttrs),
      batch
        ? new BatchLogRecordProcessor({ exporter: logExporter, scheduledDelayMillis: 5_000 })
        : new SimpleLogRecordProcessor({ exporter: logExporter }),
    ],
  });

  const meterProvider = new MeterProvider({
    resource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: metricExporter,
        exportIntervalMillis: opts.metricExportIntervalMillis ?? 60_000,
      }),
    ],
  });

  return buildTelemetry({
    enabled: true,
    attributes,
    tracer: tracerProvider.getTracer(INSTRUMENTATION_SCOPE, opts.serviceVersion),
    meter: meterProvider.getMeter(INSTRUMENTATION_SCOPE, opts.serviceVersion),
    logger: loggerProvider.getLogger(INSTRUMENTATION_SCOPE, opts.serviceVersion),
    flush: async () => {
      // Never let a telemetry failure surface in the app.
      await Promise.allSettled([
        tracerProvider.forceFlush(),
        loggerProvider.forceFlush(),
        meterProvider.forceFlush(),
      ]);
    },
    shutdown: async () => {
      await Promise.allSettled([
        tracerProvider.shutdown(),
        loggerProvider.shutdown(),
        meterProvider.shutdown(),
      ]);
    },
    registerGlobals: () => {
      // StackContextManager propagates context synchronously only; across
      // `await` pass the Context explicitly (see trackAction / tracedFetch).
      otelContext.setGlobalContextManager(new StackContextManager().enable());
      propagation.setGlobalPropagator(
        new CompositePropagator({
          propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()],
        }),
      );
      trace.setGlobalTracerProvider(tracerProvider);
      otelMetrics.setGlobalMeterProvider(meterProvider);
      otelLogs.setGlobalLoggerProvider(loggerProvider);
    },
  });
}

interface Parts {
  enabled: boolean;
  attributes: DynamicAttributes;
  tracer: Tracer;
  meter: Meter;
  logger: Logger;
  flush(): Promise<void>;
  shutdown(): Promise<void>;
  registerGlobals(): void;
}

function buildTelemetry(parts: Parts): Telemetry {
  const telemetry: Telemetry = {
    enabled: parts.enabled,
    tracer: parts.tracer,
    meter: parts.meter,
    logger: parts.logger,
    attributes: parts.attributes,
    flush: parts.flush,
    shutdown: parts.shutdown,
    registerGlobals: parts.registerGlobals,

    async trackAction(name, fn, attrs) {
      const span = telemetry.tracer.startSpan(
        name,
        { kind: SpanKind.INTERNAL, attributes: attrs },
        ROOT_CONTEXT,
      );
      const ctx = trace.setSpan(ROOT_CONTEXT, span);
      try {
        return await fn(ctx);
      } catch (err) {
        span.recordException(err instanceof Error ? err : String(err));
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: err instanceof Error ? err.message : String(err),
        });
        span.setAttribute(ATTR_ERROR_TYPE, err instanceof Error ? err.name : 'Error');
        throw err;
      } finally {
        span.end();
      }
    },

    installGlobalErrorHandler(errorUtils) {
      const previous = errorUtils.getGlobalHandler();
      errorUtils.setGlobalHandler((error, isFatal) => {
        try {
          telemetry.logger.emit({
            eventName: 'app.jserror',
            severityNumber: isFatal ? SeverityNumber.FATAL : SeverityNumber.ERROR,
            severityText: isFatal ? 'FATAL' : 'ERROR',
            body: error?.message ?? String(error),
            attributes: {
              [ATTR_EXCEPTION_TYPE]: error?.name ?? 'Error',
              [ATTR_EXCEPTION_MESSAGE]: error?.message ?? String(error),
              [ATTR_EXCEPTION_STACKTRACE]: error?.stack ?? '',
              'app.jserror.is_fatal': Boolean(isFatal),
            },
          });
          // Best effort: a fatal error may terminate the JS runtime before
          // this resolves; the native agent's crash reporter covers that case.
          void telemetry.flush();
        } finally {
          previous(error, isFatal);
        }
      });
    },

    flushOnBackground(appState) {
      return appState.addEventListener('change', (state) => {
        if (state === 'background') void telemetry.flush();
      });
    },
  };
  return telemetry;
}
