/**
 * Codegen spec for the app's own Turbo Native Module
 * (android/app/src/main/java/.../otel/OtelSessionModule.kt). It hands JS the
 * OpenTelemetry Android agent's session ID, so both layers report one session.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /** The agent's current session ID, or null if the agent is not running. */
  getSessionId(): string | null;
  /** versionName and versionCode from the app's build.gradle. */
  getAppVersion(): string;
  getBuildNumber(): string;
}

// get, not getEnforcing: on iOS and in Jest the module is absent, and the
// JS SDK then uses its own session ID.
export default TurboModuleRegistry.get<Spec>('NativeOtelSession');
