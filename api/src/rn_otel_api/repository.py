"""Reads items from PostgreSQL.

OpenTelemetry's psycopg instrumentation (loaded by `opentelemetry-instrument`)
records each query as a child span of the request, so a tap in the app traces
through the API into the database.
"""

import os
from dataclasses import dataclass
from functools import cache

from psycopg_pool import ConnectionPool


@dataclass(frozen=True)
class Item:
    id: int
    name: str
    quantity: int


class ItemRepository:
    def __init__(self, pool: ConnectionPool):
        self.pool = pool

    def list_items(self) -> list[Item]:
        with self.pool.connection() as conn:
            rows = conn.execute("SELECT id, name, quantity FROM items ORDER BY id").fetchall()
        return [Item(id=r[0], name=r[1], quantity=r[2]) for r in rows]


@cache
def pool() -> ConnectionPool:
    """One pool per process, opened on first use so /health needs no database."""
    return ConnectionPool(os.environ["DATABASE_URL"], min_size=1, max_size=5, open=True)
