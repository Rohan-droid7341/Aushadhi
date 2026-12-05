# Owner: Vaidick (P3 / matching, optimizer and privacy guardrails)
from uuid import UUID
import pytest
import time
import jwt
from fastapi import HTTPException
from fastapi.testclient import TestClient
from hypothesis import given, strategies as st
from app.main import app, limits
from app import repository, matching, tokens
from app.models import Optimize
from app.optimizer import optimize

client = TestClient(app)
MID = "10000000-0000-4000-8000-000000000001"


def test_health_and_unknown_refusal():
    assert client.get("/health").json()["mode"] == "demo"
    assert client.get("/v1/medicines/00000000-0000-4000-8000-000000000000/info").status_code == 404


def test_strength_conflict_and_ambiguity_require_review():
    data = repository.catalog()
    assert matching.match("Demo Paracetamol 250 mg", data).medicine_id is None
    assert matching.match("?mox 500", data).medicine_id is None


def test_tokens_cover_only_scanned_ids():
    token = tokens.issue([MID])
    tokens.verify(token, UUID(MID))
    with pytest.raises(HTTPException):
        tokens.verify(token, "10000000-0000-4000-8000-000000000003")
    with pytest.raises(HTTPException):
        tokens.verify(token+"changed", MID)
    expired = jwt.encode({"iss": "sasta-dawa", "aud": "reservation", "iat": int(time.time())-100,
                          "exp": int(time.time())-10, "medicine_ids": [MID], "jti": "expired"},
                         tokens.key(), algorithm="HS256")
    with pytest.raises(HTTPException):
        tokens.verify(expired, MID)


def test_upload_size_and_manual_fallback():
    limits.clear()
    response = client.post("/v1/scan/prescription", files={"image": ("test.png", b"\x89PNG\r\n\x1a\n", "image/png")})
    assert response.status_code == 503
    assert "manually" in response.json()["detail"]
    response = client.post("/v1/scan/prescription", files={"image": ("big.png", b"x"*6_000_000, "image/png")})
    assert response.status_code == 413


@given(st.integers(min_value=1, max_value=100))
def test_plan_totals_and_no_invented_offers(qty):
    request = Optimize(items=[{"medicine_id": MID, "qty": qty}], lat=26.8467, lng=80.9462)
    data = repository.catalog()
    rows = repository.candidates([MID], request.lat, request.lng, 10)
    plans = optimize(request, rows, data)
    cheapest = next(p for p in plans if p.plan_id == "cheapest")
    assert cheapest.total == 12*qty
    for plan in plans:
        assert plan.total == sum(s.subtotal for s in plan.stores)
        assert not plan.missing
        for store in plan.stores:
            assert any(str(store.store_id) == str(row["store_id"]) for row in rows)
