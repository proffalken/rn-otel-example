# OpenTelemetry in bare React Native

> **This is a personal project, and it is completely unsupported.**
> It is an example written to show one way of adding OpenTelemetry to a bare
> React Native app. It is not a product, it is not maintained on any schedule,
> and it is not supported, endorsed or reviewed by any company or vendor,
> including any whose services it can send data to. There is no warranty of
> any kind: read the code, test it yourself, and use it at your own risk.
> Issues and pull requests may not be answered.

A working example of OpenTelemetry in a bare React Native (React Native CLI)
Android app, with a sample backend in Docker Compose.

- **`app/`**: a React Native 0.89 app. The OpenTelemetry JS SDK records user
  actions, HTTP calls, errors, logs and metrics. The OpenTelemetry Android
  agent, started in `MainApplication.onCreate`, records app start, crashes and
  ANRs. Both report the same `session.id`.
- **`docker-compose.yaml`**: an OpenTelemetry Collector, a FastAPI service and
  PostgreSQL. A tap in the app traces through the API into its SQL query.
- **`docs/`**: the step-by-step guide, published at
  **https://proffalken.github.io/rn-otel-example/**. Built with
  [Zensical](https://zensical.org/); preview locally with
  `cd docs && uv run --group docs zensical serve`.

## Quick start

```sh
docker compose up --build              # collector, API and database

cd app
cp .env.example .env                   # on a phone, use your computer's LAN address
npm ci
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

Tap **Load items from the API**, then `docker compose logs -f collector` shows
the spans. To send them to an observability backend, copy `.env.example` to
`.env` and choose a collector config: see `docs/docs/backend.md`.

## Tests

```sh
cd app && npm run typecheck && npm run lint && npm test
cd app/android && ./gradlew :app:testDebugUnitTest -PreactNativeArchitectures=arm64-v8a
cd api && uv run pytest
```

CI runs all of these, builds a debug APK, and starts the Compose stack to check
that a request reaches the database.

## Licence

[MIT](LICENSE). It comes with no warranty: if it breaks, you get to keep both pieces.
