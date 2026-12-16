/**
 * A traced `fetch` wrapper for React Native.
 *
 * Why not `@opentelemetry/instrumentation-fetch`? It monkey-patches the global
 * `fetch` and leans on browser APIs (PerformanceObserver resource timing) that
 * React Native does not provide. Patching the global would also trace the OTLP
 * exporter's own requests. An explicit wrapper used by the API client is
 * smaller, testable, and keeps exporter traffic untraced.
 *
 * React Native has no async context propagation (no AsyncLocalStorage, no
 * zones), so a parent context must be passed in explicitly rather than read
 * from `context.active()` across an `await`.
 */
import {
  context as otelContext,
  type Context,
  type Meter,
  SpanKind,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api';
import { W3CTraceContextPropagator } from '@opentelemetry/core';

import { originOf } from './config';
import {
  ATTR_ERROR_TYPE,
  ATTR_HTTP_REQUEST_METHOD,
  ATTR_HTTP_RESPONSE_STATUS_CODE,
  ATTR_SERVER_ADDRESS,
  ATTR_SERVER_PORT,
  ATTR_URL_FULL,
  ATTR_URL_TEMPLATE,
  METRIC_HTTP_CLIENT_REQUEST_DURATION,
} from './semconv';

export interface TracedRequestInit extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>;
  /** Low-cardinality route, e.g. `/api/v1/components/{id}`; used in the span name. */
  urlTemplate?: string;
  /** Parent for the client span (pass it explicitly: see module comment). */
  parentContext?: Context;
}

export type TracedFetch = (url: string, init?: TracedRequestInit) => Promise<Response>;

export interface TracedFetchOptions {
  tracer: Tracer;
  meter: Meter;
  propagateTraceHeaderOrigins: string[];
  fetchImpl?: typeof fetch;
}

const propagator = new W3CTraceContextPropagator();
const HOST_PORT_RE = /^(https?):\/\/(?:[^@/?#]*@)?(\[[^\]]+\]|[^:/?#]+)(?::(\d+))?/i;

function serverOf(url: string): { address?: string; port?: number } {
  const m = HOST_PORT_RE.exec(url);
  if (!m) return {};
  const scheme = m[1].toLowerCase();
  const port = m[3] ? Number(m[3]) : scheme === 'https' ? 443 : 80;
  return { address: m[2].toLowerCase(), port };
}

/** Strip any `user:password@` from a URL before recording it (semconv requirement). */
function redactCredentials(url: string): string {
  return url.replace(/^(https?:\/\/)[^@/?#]*@/i, '$1REDACTED:REDACTED@');
}

export function createTracedFetch(opts: TracedFetchOptions): TracedFetch {
  const fetchImpl = opts.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const duration = opts.meter.createHistogram(METRIC_HTTP_CLIENT_REQUEST_DURATION, {
    description: 'Duration of HTTP client requests.',
    unit: 's',
    advice: {
      // Semconv-recommended bucket boundaries for this metric.
      explicitBucketBoundaries: [
        0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10,
      ],
    },
  });

  return async function tracedFetch(url, init = {}) {
    const { urlTemplate, parentContext, headers: inHeaders, ...rest } = init;
    const method = (rest.method ?? 'GET').toUpperCase();
    const server = serverOf(url);
    const parent = parentContext ?? otelContext.active();

    const span = opts.tracer.startSpan(
      urlTemplate ? `${method} ${urlTemplate}` : method,
      {
        kind: SpanKind.CLIENT,
        attributes: {
          [ATTR_HTTP_REQUEST_METHOD]: method,
          [ATTR_URL_FULL]: redactCredentials(url),
          ...(urlTemplate ? { [ATTR_URL_TEMPLATE]: urlTemplate } : {}),
          ...(server.address ? { [ATTR_SERVER_ADDRESS]: server.address } : {}),
          ...(server.port ? { [ATTR_SERVER_PORT]: server.port } : {}),
        },
      },
      parent,
    );

    const headers: Record<string, string> = { ...(inHeaders ?? {}) };
    const origin = originOf(url);
    if (origin && opts.propagateTraceHeaderOrigins.includes(origin)) {
      propagator.inject(trace.setSpan(parent, span), headers, {
        set: (carrier, key, value) => {
          (carrier as Record<string, string>)[key] = value;
        },
      });
    }

    const metricAttrs: Record<string, string | number> = {
      [ATTR_HTTP_REQUEST_METHOD]: method,
      ...(server.address ? { [ATTR_SERVER_ADDRESS]: server.address } : {}),
      ...(server.port ? { [ATTR_SERVER_PORT]: server.port } : {}),
      ...(urlTemplate ? { [ATTR_URL_TEMPLATE]: urlTemplate } : {}),
    };
    const started = Date.now();

    try {
      const response = await fetchImpl(url, { ...rest, method, headers });
      span.setAttribute(ATTR_HTTP_RESPONSE_STATUS_CODE, response.status);
      metricAttrs[ATTR_HTTP_RESPONSE_STATUS_CODE] = response.status;
      // For CLIENT spans, semconv treats both 4xx and 5xx as errors.
      if (response.status >= 400) {
        span.setStatus({ code: SpanStatusCode.ERROR });
        span.setAttribute(ATTR_ERROR_TYPE, String(response.status));
        metricAttrs[ATTR_ERROR_TYPE] = String(response.status);
      }
      return response;
    } catch (err) {
      const errorType = err instanceof Error ? err.name : 'Error';
      span.recordException(err instanceof Error ? err : String(err));
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: err instanceof Error ? err.message : String(err),
      });
      span.setAttribute(ATTR_ERROR_TYPE, errorType);
      metricAttrs[ATTR_ERROR_TYPE] = errorType;
      throw err;
    } finally {
      duration.record((Date.now() - started) / 1000, metricAttrs);
      span.end();
    }
  };
}
