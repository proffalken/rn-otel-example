/**
 * Device details from React Native's own `Platform` module, so a bare app
 * needs no device-info package. Only the values the OpenTelemetry Android
 * agent also reports are copied; the build fingerprint and serial are not.
 */
import type { DeviceInfo } from './resource';

export interface PlatformLike {
  OS: string;
  Version: number | string;
  constants: Record<string, unknown>;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

export function deviceInfoFromPlatform(platform: PlatformLike): DeviceInfo {
  const android = platform.OS === 'android';
  const c = android ? platform.constants : {};
  const model = str(c.Model);
  return {
    manufacturer: str(c.Manufacturer),
    modelName: model,
    modelId: model,
    // resource.ts always sets os.name=Android itself.
    osName: null,
    osVersion: str(c.Release),
    platformApiLevel: android && typeof platform.Version === 'number' ? platform.Version : null,
    osBuildId: null,
  };
}
