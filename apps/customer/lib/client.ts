// Owner: Rohan (P2 / typed RPC, API and development adapter)
import { createClient } from "@supabase/supabase-js";
import {
  LUCKNOW,
  type Medicine,
  type Price,
  type Store,
} from "@sasta/contracts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;
export const demo =
  process.env.NODE_ENV !== "production" &&
  process.env.NEXT_PUBLIC_USE_MOCKS !== "0";

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}${path}`,
    {
      method: body === undefined ? "GET" : "POST",
      headers:
        body instanceof FormData ? {} : { "Content-Type": "application/json" },
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
    },
  );
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      typeof error.detail === "string" ? error.detail : "Request failed",
    );
  }
  return response.json() as Promise<T>;
}

export async function rpc<T>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (!supabase) throw new Error("Configure Supabase to use live data.");
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export type Location = typeof LUCKNOW;
async function fixtures() {
  if (!demo) throw new Error("Demo fixtures unavailable in production");
  return (await import("@sasta/contracts/fixtures")).default;
}
export async function search(
  q: string,
  location: Location,
): Promise<Medicine[]> {
  if (!demo) return rpc("search_medicines", { q, ...location, lim: 100 });
  const data = await fixtures();
  return data.medicines.filter((m) =>
    `${m.brand} ${m.generic_name} ${m.category}`
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
}
export async function prices(
  medicine_id: string,
  location: Location,
): Promise<Price[]> {
  if (!demo) return rpc("medicine_store_prices", { medicine_id, ...location });
  const data = await fixtures();
  return data.offers
    .filter((o) => data.medicines[o.medicine].medicine_id === medicine_id)
    .map((o) => ({
      ...(data.stores[o.store] as Store),
      medicine_id,
      price: o.price,
      mrp: data.medicines[o.medicine].mrp,
      availability: o.qty <= 5 ? ("low" as const) : ("in_stock" as const),
      updated_at: "2026-01-01T00:00:00Z",
      deals: [],
    }));
}
export async function nearby(location: Location): Promise<Store[]> {
  if (!demo) return rpc("nearby_stores", { ...location });
  return (await fixtures()).stores as Store[];
}
export function ageLabel(timestamp: string, now = Date.now()) {
  const minutes = Math.max(
    0,
    Math.floor((now - Date.parse(timestamp)) / 60_000),
  );
  return minutes < 1
    ? "Updated just now"
    : `Updated ${minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr`} ago`;
}
