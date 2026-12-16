/**
 * Telemetry configuration, parsed from build-time environment variables.
 *
 * The shape mirrors the standard OTEL_* variables (endpoint, headers, service
 * name, resource attributes) so the same mental model works for the app, the
 * backend and the native Android agent. Telemetry is OFF unless an OTLP
 * endpoint is configured — nothing about the destination platform is assumed.
 */

export interface RawTelemetryEnv {
  otlpEndpoint?: string;
  otlpHeaders?: string;
  serviceName?: string;
  resourceAttributes?: string;
  apiUrl?: string;
  propagateOrigins?: string;
}

export interface TelemetryConfig {
  enabled: boolean;
  endpoint: string;
  tracesUrl: string;
  metricsUrl: string;
  logsUrl: string;
  headers: Record<string, string>;
  serviceName: string;
  resourceAttributes: Record<string, string>;
  /** Origins that receive a W3C `traceparent` header on outgoing requests. */
  propagateTraceHeaderOrigins: string[];
}

export const DEFAULT_SERVICE_NAME = 'rn-otel-example-app';

/**
 * Parse the OTel spec's `key1=value1,key2=value2` list format (used by
 * OTEL_EXPORTER_OTLP_HEADERS and OTEL_RESOURCE_ATTRIBUTES). Values are
 * URL-decoded; malformed entries are skipped.
 */
export function parseKeyValueList(input: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input) return out;
  for (const entry of input.split(',')) {
    const idx = entry.indexOf('=');
    if (idx <= 0) continue;
    const key = entry.slice(0, idx).trim();
    const rawValue = entry.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawValue);
    } catch {
      out[key] = rawValue;
    }
  }
  return out;
}

const ORIGIN_RE = /^(https?:\/\/[^/?#\s]+)/i;

/**
 * `scheme://host[:port]` of an http(s) URL, or null. Deliberately avoids the
 * `URL` class: React Native's built-in implementation has historically not
 * implemented properties such as `origin`.
 */
export function originOf(url: string | undefined): string | null {
  if (!url) return null;
  const m = ORIGIN_RE.exec(url.trim());
  return m ? m[1].toLowerCase() : null;
}

export function parseTelemetryConfig(env: RawTelemetryEnv): TelemetryConfig {
  const origin = originOf(env.otlpEndpoint);
  // Keep any path prefix the collector sits behind, minus trailing slashes.
  const endpoint = origin ? env.otlpEndpoint!.trim().replace(/\/+$/, '') : '';

  const propagate: string[] = [];
  for (const candidate of [env.apiUrl, ...(env.propagateOrigins ?? '').split(',')]) {
    const o = originOf(candidate);
    if (o && !propagate.includes(o)) propagate.push(o);
  }

  return {
    enabled: endpoint !== '',
    endpoint,
    tracesUrl: endpoint ? `${endpoint}/v1/traces` : '',
    metricsUrl: endpoint ? `${endpoint}/v1/metrics` : '',
    logsUrl: endpoint ? `${endpoint}/v1/logs` : '',
    headers: parseKeyValueList(env.otlpHeaders),
    serviceName: env.serviceName?.trim() || DEFAULT_SERVICE_NAME,
    resourceAttributes: parseKeyValueList(env.resourceAttributes),
    propagateTraceHeaderOrigins: propagate,
  };
}
