# OpenTelemetry in bare React Native

!!! warning "Personal project, completely unsupported"
    This example is a personal project. It is not a product, it is not
    maintained on any schedule, and it is not supported, endorsed or reviewed
    by any company or vendor, including any whose services it can send data
    to. There is no warranty of any kind: use it at your own risk.

This repository is a working example of OpenTelemetry in a bare React Native
(React Native CLI) Android app. It has two parts:

- `app/`: a one-screen React Native 0.89 app that sends traces, metrics and
  logs from its JavaScript and from native Android code.
- `docker-compose.yaml`: an OpenTelemetry Collector, a sample Python API and a
  PostgreSQL database, so one tap in the app can be followed from the phone to
  a SQL query.

## How it fits together

| Layer | What it uses | What it records |
| --- | --- | --- |
| App, JavaScript | OpenTelemetry JS 3.x SDK, OTLP/HTTP exporters | User actions, HTTP calls to the API, errors, logs, metrics |
| App, native Android | OpenTelemetry Android agent, started in `MainApplication.onCreate` | App start, crashes, ANRs, slow and frozen frames |
| Collector | `otel/opentelemetry-collector-contrib` | Receives OTLP from the app and the API, forwards it on |
| API | FastAPI with `opentelemetry-instrument` | Server spans that continue the app's trace, SQL query spans |
| Database | PostgreSQL | Queried by the API |

The JavaScript and native layers report the same `session.id`: a small Turbo
Native Module hands the agent's session ID to the JavaScript SDK. The app's
traced `fetch` sends a W3C `traceparent` header, so the API's spans join the
trace that started with the tap.

## Quick start

You need Docker, Node.js 26, JDK 17 or later, the Android SDK, and an Android
phone or emulator.

1. Start the backend. The collector prints a summary of what it receives.

    ```sh
    docker compose up --build
    ```

2. Configure the app. On a phone, use your computer's LAN address instead of
   `10.0.2.2` (the emulator's address for the host).

    ```sh
    cd app
    cp .env.example .env
    npm ci
    ```

3. Build and install a release APK.

    ```sh
    cd android
    ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
    adb install -r app/build/outputs/apk/release/app-release.apk
    ```

4. Open the app and tap **Load items from the API**. The collector's log
   (`docker compose logs -f collector`) shows spans from
   `rn-otel-example-app` and `rn-otel-example-api`.

To see the traces in an observability backend, point the collector at it: see
[Backend and collector](backend.md).

## Versions

These versions were tested together on a physical Android phone on
16 December 2026.

| Component | Version |
| --- | --- |
| React Native | 0.89.1 |
| `@opentelemetry/api` | 1.10 |
| `@opentelemetry/sdk-trace`, `sdk-logs`, `sdk-metrics`, `resources`, `core` | 3.1 |
| `@opentelemetry/exporter-{trace,logs,metrics}-otlp-http` | 0.302 |
| `@opentelemetry/semantic-conventions` | 1.45 |
| `io.opentelemetry.android:android-agent` | 1.9.0-alpha |
| `react-native-config` | 1.7.2 |
| OpenTelemetry Collector contrib | 0.167.0 |
| Python / FastAPI / OpenTelemetry Python instrumentation | 3.15 / 0.168 / 0.67b1 |
| PostgreSQL | 19 |
