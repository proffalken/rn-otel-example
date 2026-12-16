from fastapi.testclient import TestClient

from rn_otel_api.main import app, get_repository
from rn_otel_api.repository import Item


class FakeRepository:
    def __init__(self, items: list[Item]):
        self.items = items

    def list_items(self) -> list[Item]:
        return self.items


def client_with(items: list[Item]) -> TestClient:
    app.dependency_overrides[get_repository] = lambda: FakeRepository(items)
    return TestClient(app)


def test_health_needs_no_database():
    app.dependency_overrides.clear()
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_items_come_from_the_repository():
    client = client_with([Item(id=1, name="Resistor 10k", quantity=250), Item(id=2, name="LED red", quantity=40)])
    response = client.get("/api/items")
    assert response.status_code == 200
    assert response.json() == [
        {"id": 1, "name": "Resistor 10k", "quantity": 250},
        {"id": 2, "name": "LED red", "quantity": 40},
    ]


def test_an_empty_table_is_an_empty_list():
    assert client_with([]).get("/api/items").json() == []
