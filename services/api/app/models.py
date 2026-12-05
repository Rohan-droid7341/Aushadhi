# Owner: Vaidik (P3 / validated API contract models)
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CatalogIngredient(StrictModel):
    salt: str
    strength: str


class CatalogMedicine(StrictModel):
    medicine_id: UUID
    brand: str
    manufacturer: str
    strength: str
    form: str
    pack_size: str
    composition: list[CatalogIngredient]
    mrp: float | None


class Candidate(StrictModel):
    medicine_id: UUID
    brand: str
    score: float = Field(ge=0, le=1)


class Match(StrictModel):
    medicine_id: UUID | None
    candidates: list[Candidate]
    confidence: float = Field(ge=0, le=1)


class Texts(StrictModel):
    texts: list[str] = Field(min_length=1, max_length=50)


class BasketCheck(StrictModel):
    medicine_ids: list[UUID] = Field(min_length=1, max_length=50)


class Item(StrictModel):
    medicine_id: UUID
    qty: int = Field(ge=1, le=1000)


class Weights(StrictModel):
    lam: float = Field(default=8, ge=0, le=1000)
    trip_penalty: float = Field(default=15, ge=0, le=1000)


class Optimize(StrictModel):
    items: list[Item] = Field(min_length=1, max_length=50)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    radius_km: float = Field(default=10, gt=0, le=100)
    weights: Weights = Field(default_factory=Weights)


class PlanItem(Item):
    price: float


class PlanStore(StrictModel):
    store_id: UUID
    subtotal: float
    distance_km: float
    items: list[PlanItem]


class Plan(StrictModel):
    plan_id: Literal["cheapest", "nearest", "balanced", "partial"]
    stores: list[PlanStore]
    total: float
    total_distance_km: float
    savings_vs_mrp: float
    missing: list[UUID]


class Plans(StrictModel):
    plans: list[Plan]


class Parsed(StrictModel):
    name: str | None = None
    strength: str | None = None
    form: str | None = None
    dose: str | None = None
    frequency: str | None = None
    duration: str | None = None


class ScanItem(StrictModel):
    raw_text: str
    parsed: Parsed
    match: Match
    needs_review: bool


class Scan(StrictModel):
    scan_id: str
    items: list[ScanItem]
    warnings: list[str]
    rx_token: str | None


class Strip(StrictModel):
    candidates: list[Candidate]


class StockOffer(StrictModel):
    medicine_id: UUID
    store_id: UUID
    price: float = Field(ge=0)
    mrp: float = Field(ge=0)
    availability: str
    distance_km: float = Field(ge=0)


class ScanStockItem(ScanItem):
    offers: list[StockOffer]
    candidate_offers: list[StockOffer]
    in_stock: bool


class ScanStock(StrictModel):
    scan_id: str
    items: list[ScanStockItem]
    warnings: list[str]
    rx_token: str | None


class Duplicate(StrictModel):
    salt_key: str
    medicine_ids: list[UUID]


class CheckResult(StrictModel):
    duplicate_salt: list[Duplicate]
    rx_required: list[UUID]


class Info(StrictModel):
    uses: list[str]
    side_effects: list[str]
    precautions: list[str]
    disclaimer: str
    source: str
    generated_at: str
    reviewed: bool = False


class Explainer(StrictModel):
    why_same: list[str]
    ask_your_pharmacist: list[str]


class ReservationInput(Item):
    store_id: UUID
    contact: str = Field(min_length=5, max_length=100)
    rx_token: str | None = None


class Reservation(StrictModel):
    id: UUID
    store_id: UUID
    medicine_id: UUID
    qty: int
    contact: str
    status: str
    expires_at: str
    created_at: str
