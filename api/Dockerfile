FROM python:3.15-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.13.16 /uv /bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock README.md ./
RUN uv sync --frozen --no-dev --no-install-project
COPY src ./src
RUN uv sync --frozen --no-dev

FROM python:3.15-slim
RUN useradd --system --uid 10001 api
COPY --from=build /app /app
ENV PATH="/app/.venv/bin:$PATH"
USER api
EXPOSE 8000
# opentelemetry-instrument loads the FastAPI and psycopg instrumentation and
# configures export from the standard OTEL_* environment variables.
CMD ["opentelemetry-instrument", "uvicorn", "rn_otel_api.main:app", "--host", "0.0.0.0", "--port", "8000"]
