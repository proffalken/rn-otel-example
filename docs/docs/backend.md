# Backend and collector

`docker-compose.yaml` runs three services.

| Service | Image | Port on your computer | Purpose |
| --- | --- | --- | --- |
| `collector` | `otel/opentelemetry-collector-contrib:0.167.0` | 4318 (OTLP/HTTP), 4317 (OTLP/gRPC) | Receives telemetry from the app and the API |
| `api` | built from `api/` | 8000 (`API_PORT` in `.env`) | `GET /health` and `GET /api/items` |
| `db` | `postgres:19-alpine` | none | The `items` table, created and filled by `db/init.sql` |

## The API

The API has no telemetry code. The container runs
`opentelemetry-instrument uvicorn ...`, and `opentelemetry-distro` instruments
FastAPI and psycopg from the `OTEL_*` variables in `docker-compose.yaml`:

- the FastAPI server span continues the app's trace from `traceparent`;
- each SQL query is a child span of the request.

Run its tests with `cd api && uv run pytest`.

## Where the telemetry goes

The collector config is chosen with `COLLECTOR_CONFIG` in `.env` (copy
`.env.example`):

| `COLLECTOR_CONFIG` | Sends to |
| --- | --- |
| `config.yaml` (default) | The collector's own log only: `docker compose logs -f collector` |
| `config.otlp.yaml` | The log, and any OTLP/HTTP backend: set `OTLP_BACKEND_ENDPOINT` and `OTLP_BACKEND_AUTHORIZATION` |
| `config.dash0.yaml` | The log, and [Dash0](https://www.dash0.com): set `DASH0_ENDPOINT`, `DASH0_AUTH_TOKEN` and `DASH0_DATASET` |

The app can also send straight to a backend without the collector: set
`OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` in `app/.env`.
The token is then compiled into the APK, so it must be one that can only ingest
data.

## Sending to Dash0

- **Endpoint:** your region's ingress, for example
  `https://ingress.europe-west4.gcp.dash0.com`.
- **Token:** create one with ingesting permission only. If you restrict its
  signal types, allow spans, logs and metrics.
- **Dataset:** send the `Dash0-Dataset` header. Without it, data goes to the
  dataset named `default`.
- **Resource type:** Dash0 labels the app's JavaScript telemetry `browser`
  (its SDK reports `telemetry.sdk.language=webjs`) but leaves the Android agent
  untyped. Adding `dash0.resource.type=browser` to `OTEL_RESOURCE_ATTRIBUTES` in
  `app/.env` puts both under the same type. Leave it out for other backends.
- **Namespace:** use the same `service.namespace` for the app and the API, so
  they sit together in the service map.
