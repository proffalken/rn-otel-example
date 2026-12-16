# Android app setup

These are the steps the example app follows, in the order to apply them to an
existing bare React Native app. File paths are relative to `app/`.

## 1. Install the packages

```sh
npm install @opentelemetry/api @opentelemetry/api-logs @opentelemetry/core \
  @opentelemetry/sdk-trace @opentelemetry/sdk-logs @opentelemetry/sdk-metrics \
  @opentelemetry/resources @opentelemetry/semantic-conventions \
  @opentelemetry/exporter-trace-otlp-http @opentelemetry/exporter-logs-otlp-http \
  @opentelemetry/exporter-metrics-otlp-http react-native-config
```

In `android/app/build.gradle`, apply `react-native-config`'s Gradle script and
add the Android agent:

```groovy
apply plugin: "com.facebook.react"
apply from: project(':react-native-config').projectDir.getPath() + "/dotenv.gradle"

dependencies {
    implementation platform("io.opentelemetry.android:opentelemetry-android-bom:1.9.0-alpha")
    implementation "io.opentelemetry.android:android-agent"
}
```

The agent needs Android 8.0: set `minSdkVersion = 26` in `android/build.gradle`.

## 2. Configure from one `.env`

`react-native-config` reads `.env` at build time and exposes each value to
JavaScript (`Config.OTEL_SERVICE_NAME`) and to Kotlin
(`BuildConfig.OTEL_SERVICE_NAME`). The variables use the standard OpenTelemetry
names; see `.env.example`.

- Leave `OTEL_EXPORTER_OTLP_ENDPOINT` empty to turn telemetry off.
- Every key that Kotlin reads must exist in `.env`, even if empty: the library
  only generates `BuildConfig` fields for keys it finds.
- The values are compiled into the APK. Never put a secret there: send to a
  collector, or use a token that can only ingest.
- Build from another file with `ENVFILE=.env.production`.

## 3. Start the JavaScript SDK first

`index.js` imports `src/telemetry` before `AppRegistry.registerComponent`, so
the global error handler is in place before app code runs.
`src/telemetry/sdk.ts` builds a `TracerProvider` (`BatchSpanProcessor`), a
`LoggerProvider` (`BatchLogRecordProcessor`) and a `MeterProvider`
(`PeriodicExportingMetricReader`). All three use OTLP/HTTP exporters and share
one resource.

## 4. Set the resource

The resource carries `service.name`, `service.version` and the attributes in
`OTEL_RESOURCE_ATTRIBUTES` (including `service.namespace` and
`deployment.environment.name`). Device attributes come from React Native's own
`Platform.constants` (`Manufacturer`, `Model`, `Release`) and `Platform.Version`
(the API level), in `src/telemetry/platform.ts`; no extra package is needed.
`os.name` is set to `Android` in code, because vendors report it differently.

## 5. Pass context explicitly

React Native does not carry the active OpenTelemetry context across `await`.
`telemetry.trackAction(name, fn)` starts a span for a user action and hands its
`Context` to `fn`, which passes it to the HTTP call as `parentContext`.

## 6. Wrap `fetch`, don't patch it

`src/telemetry/fetch.ts` is a traced `fetch` for API calls. It creates a
`CLIENT` span and adds `traceparent` only for the origins in `API_URL` and
`OTEL_PROPAGATE_TRACE_ORIGINS`. Patching the global `fetch` would also trace
the exporters' own requests.

## 7. Record errors and flush on background

The SDK installs a global error handler (`ErrorUtils`) that records the
exception, and flushes all providers when `AppState` changes to `background`.

## 8. Start the native agent in `MainApplication`

A bare app owns `android/`, so `MainApplication.onCreate` starts the agent
before `loadReactNative`. The code is in
`android/app/src/main/java/com/example/rnotel/`:

- `otel/OtelConfig.kt` parses the `BuildConfig` strings (headers and resource
  attributes use the `k1=v1,k2=v2` format).
- `otel/OtelRum.kt` calls `OpenTelemetryRumInitializer.initialize(...)` inside
  `runCatching`, so a failure is logged and never crashes the app. Disk
  buffering is on, so data recorded offline or just before a crash is kept.

## 9. Share the session with JavaScript

A Turbo Native Module returns the agent's session ID to JavaScript:

- the spec is `src/specs/NativeOtelSession.ts`, with `codegenConfig` in
  `package.json`;
- `otel/OtelSessionModule.kt` implements it, and `otel/OtelSessionPackage.kt`
  registers it in `MainApplication`'s package list.

The JavaScript SDK stamps that ID as `session.id` on every span and log record.

## 10. Build for release

```sh
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The release build uses the template's debug signing key; add your own signing
config before publishing. Release builds refuse plain `http://` URLs. For
trying the example against the local stack, `ALLOW_CLEARTEXT_HTTP=true` in
`.env` allows them (see `android/app/build.gradle`); don't ship it.

On a machine with 16 GB of memory or less, add
`--max-workers=1 -Pkotlin.compiler.execution.strategy=in-process` and set
`CMAKE_BUILD_PARALLEL_LEVEL=2`.
