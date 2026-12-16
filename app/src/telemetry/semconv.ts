/**
 * Semantic-convention attribute keys used by the app.
 *
 * Stable keys come from `@opentelemetry/semantic-conventions`. Incubating
 * (unstable) keys are copied here instead of imported from
 * `@opentelemetry/semantic-conventions/incubating`, as that package's README
 * recommends: the incubating entry point may break in minor releases.
 */
export {
  ATTR_DEPLOYMENT_ENVIRONMENT_NAME,
  ATTR_ERROR_TYPE,
  ATTR_EXCEPTION_MESSAGE,
  ATTR_EXCEPTION_STACKTRACE,
  ATTR_EXCEPTION_TYPE,
  ATTR_HTTP_REQUEST_METHOD,
  ATTR_HTTP_RESPONSE_STATUS_CODE,
  ATTR_SERVER_ADDRESS,
  ATTR_SERVER_PORT,
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
  ATTR_URL_FULL,
  METRIC_HTTP_CLIENT_REQUEST_DURATION,
} from '@opentelemetry/semantic-conventions';

// ── Incubating (copied) ──────────────────────────────────────────────────────
export const ATTR_SESSION_ID = 'session.id' as const;
export const ATTR_APP_SCREEN_NAME = 'app.screen.name' as const;
export const ATTR_APP_BUILD_ID = 'app.build_id' as const;
export const ATTR_APP_INSTALLATION_ID = 'app.installation.id' as const;
export const ATTR_DEVICE_MANUFACTURER = 'device.manufacturer' as const;
export const ATTR_DEVICE_MODEL_IDENTIFIER = 'device.model.identifier' as const;
export const ATTR_DEVICE_MODEL_NAME = 'device.model.name' as const;
export const ATTR_OS_NAME = 'os.name' as const;
export const ATTR_OS_VERSION = 'os.version' as const;
export const ATTR_OS_TYPE = 'os.type' as const;
export const ATTR_URL_TEMPLATE = 'url.template' as const;

