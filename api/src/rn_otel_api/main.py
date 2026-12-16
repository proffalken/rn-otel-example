"""HTTP API. Run with `opentelemetry-instrument uvicorn rn_otel_api.main:app`:
the OpenTelemetry distro then instruments FastAPI and psycopg from the
standard OTEL_* environment variables, with no telemetry code here.
"""

from dataclasses import asdict
from typing import Annotated, Protocol

from fastapi import Depends, FastAPI

from rn_otel_api.repository import Item, ItemRepository, pool

app = FastAPI(title="React Native OpenTelemetry example API")


class Repository(Protocol):
    def list_items(self) -> list[Item]: ...


def get_repository() -> Repository:
    return ItemRepository(pool())


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/items")
def list_items(repo: Annotated[Repository, Depends(get_repository)]) -> list[dict]:
    return [asdict(item) for item in repo.list_items()]
