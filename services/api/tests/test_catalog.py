"""Regression coverage for the bundled catalog's public search contract."""
from fastapi.testclient import TestClient

from app.main import app


def test_catalog_search_uses_dataset_without_inventory_claims():
    client = TestClient(app)
    response = client.get("/v1/catalog/search", params={"q": "Augmentin 625", "limit": 1})
    assert response.status_code == 200
    [medicine] = response.json()
    assert "augmentin 625" in medicine["brand"].lower()
    assert medicine["composition"]
    assert not {"availability", "store_id", "price", "rx_required"} & medicine.keys()

    response = client.get("/v1/catalog/search", params={"q": "amoxicillin", "limit": 5})
    assert response.status_code == 200
    assert response.json()


def test_catalog_validates_search_limits():
    client = TestClient(app)
    assert client.get("/v1/catalog/search", params={"q": "x"}).status_code == 422
    assert client.get("/v1/catalog/search", params={"q": "tablet", "limit": 51}).status_code == 422
    assert client.get("/v1/catalog/search", params={"q": '"" *'}).json() == []
