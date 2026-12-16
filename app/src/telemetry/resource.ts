/**
 * Resource attributes describing the device, OS and app build.
 *
 * Kept as a pure function over plain device/app values (see platform.ts) so it
 * is testable without native modules. Deliberately excludes identifiers that
 * are personal data (the user-chosen device name, Android ID).
 */
import type { Attributes } from '@opentelemetry/api';

import {
  ATTR_APP_BUILD_ID,
  ATTR_DEVICE_MANUFACTURER,
  ATTR_DEVICE_MODEL_IDENTIFIER,
  ATTR_DEVICE_MODEL_NAME,
  ATTR_OS_NAME,
  ATTR_OS_TYPE,
  ATTR_OS_VERSION,
} from './semconv';

const ATTR_OS_BUILD_ID = 'os.build_id' as const;
// Emitted by the OpenTelemetry Android agent; mirrored so JS and native match.
const ATTR_ANDROID_OS_API_LEVEL = 'android.os.api_level' as const;

export interface DeviceInfo {
  manufacturer: string | null;
  modelName: string | null;
  modelId: string | null;
  /** Unreliable on Android: some vendors return the build fingerprint. Not used. */
  osName: string | null;
  osVersion: string | null;
  platformApiLevel: number | null;
  osBuildId: string | null;
  /** Present on the input only so tests can prove it is never copied. */
  deviceName?: string | null;
}

export interface AppInfo {
  nativeApplicationVersion: string | null;
  nativeBuildVersion: string | null;
  applicationId: string | null;
}

export function buildResourceAttributes(device: DeviceInfo, app: AppInfo): Attributes {
  const attrs: Attributes = {
    // Android runs a Linux kernel; semconv's os.type enum has no "android".
    [ATTR_OS_TYPE]: 'linux',
    // Android only. Vendor-reported OS names vary (some return the build
    // fingerprint), so the name is set here rather than read from the device.
    [ATTR_OS_NAME]: 'Android',
  };
  const put = (key: string, value: string | null | undefined) => {
    if (value) attrs[key] = value;
  };
  put(ATTR_DEVICE_MANUFACTURER, device.manufacturer);
  put(ATTR_DEVICE_MODEL_NAME, device.modelName);
  // Same as the native agent: Build.MODEL for both name and identifier.
  put(ATTR_DEVICE_MODEL_IDENTIFIER, device.modelId ?? device.modelName);
  put(ATTR_OS_VERSION, device.osVersion);
  if (device.platformApiLevel) attrs[ATTR_ANDROID_OS_API_LEVEL] = String(device.platformApiLevel);
  put(ATTR_OS_BUILD_ID, device.osBuildId);
  put(ATTR_APP_BUILD_ID, app.nativeBuildVersion);
  return attrs;
}
