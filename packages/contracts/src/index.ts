// Owner: Anjali (P1 / frozen shared contracts)
export type { Database } from "./database.generated";
export type {
  paths as ApiPaths,
  components as ApiComponents,
} from "./api.generated";
export type UUID = string;
export type Composition = { salt: string; strength: string }[];
export interface Medicine {
  medicine_id: UUID;
  brand: string;
  generic_name: string;
  composition: Composition;
  salt_key: string;
  strength: string;
  form: string;
  pack_size: string;
  manufacturer: string;
  category: string;
  mrp: number;
  rx_required: boolean;
  is_jan_aushadhi: boolean;
  min_price: number | null;
  stores_count: number;
}
export interface Store {
  store_id: UUID;
  store_name: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  distance_km: number;
  badges: string[];
  source: "demo" | "shop_signup" | "osm";
  pharmacist_name: string | null;
  verified: boolean;
  is_open: boolean | null;
}
export interface Price extends Store {
  medicine_id: UUID;
  price: number;
  mrp: number;
  availability: "in_stock" | "low";
  updated_at: string;
  deals: { discount_pct: number }[];
}
export interface Match {
  medicine_id: UUID | null;
  candidates: { medicine_id: UUID; brand: string; score: number }[];
  confidence: number;
}
export interface Scan {
  scan_id: string;
  items: {
    raw_text: string;
    parsed: {
      name: string | null;
      strength: string | null;
      form: string | null;
      dose?: string | null;
      frequency?: string | null;
      duration?: string | null;
    };
    match: Match;
    needs_review: boolean;
  }[];
  warnings: string[];
  rx_token: string | null;
}
export interface BasketItem {
  medicine_id: UUID;
  qty: number;
}
export interface Plan {
  plan_id: "cheapest" | "nearest" | "balanced" | "partial";
  stores: {
    store_id: UUID;
    subtotal: number;
    distance_km: number;
    items: { medicine_id: UUID; price: number; qty: number }[];
  }[];
  total: number;
  total_distance_km: number;
  savings_vs_mrp: number;
  missing: UUID[];
}
export interface RpcArgs {
  search_medicines: {
    q: string;
    lat: number;
    lng: number;
    radius_km: number;
    lim: number;
  };
  medicine_store_prices: {
    medicine_id: UUID;
    lat: number;
    lng: number;
    radius_km: number;
  };
  generic_alternatives: {
    medicine_id: UUID;
    lat: number;
    lng: number;
    radius_km: number;
  };
  basket_candidates: {
    medicine_ids: UUID[];
    lat: number;
    lng: number;
    radius_km: number;
  };
  nearby_stores: { lat: number; lng: number; radius_km: number };
  store_detail: { store_id: UUID };
  deals_near: { lat: number; lng: number; radius_km: number };
  categories: Record<string, never>;
}
export const LUCKNOW = { lat: 26.8467, lng: 80.9462, radius_km: 10 };
export const DISCLAIMER =
  "Information only, not medical advice. Ask a doctor or pharmacist before switching medicines. No dosage recommendations.";
