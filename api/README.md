# Sample API

A FastAPI service with two endpoints, used by the React Native example app:

- `GET /health`: returns `{"status": "ok"}` without touching the database.
- `GET /api/items`: returns the rows of the `items` table in PostgreSQL.

It has no telemetry code. `opentelemetry-instrument` (from
`opentelemetry-distro`) instruments FastAPI and psycopg when the container
starts, configured by the `OTEL_*` variables in `../docker-compose.yaml`. The
server span continues the app's trace from its `traceparent` header, and each
SQL query is a child span.

```sh
uv sync
uv run pytest
```
