// Owner: Rohan (P2 / customer home, review, basket and results journeys)
"use client";
import dynamic from "next/dynamic";
import { useEffect, useState, useRef } from "react";
import {
  LUCKNOW,
  DISCLAIMER,
  type Medicine,
  type Price,
  type Store,
  type Scan,
  type ApiComponents,
  type Plan,
  type Match,
} from "@sasta/contracts";
import {
  search,
  prices,
  nearby,
  categories,
  rpc,
  api,
  supabase,
  demo,
  ageLabel,
} from "../lib/client";
import { features, copy } from "../lib/features";
import { Button } from "../components/button";

const StoreMap = dynamic(() => import("../components/store-map"), {
  ssr: false,
});
type ScanStock = ApiComponents["schemas"]["ScanStock"];
type ReviewScan = Omit<ScanStock, "items"> & {
  items: (Omit<Scan["items"][number], "parsed"> &
    Pick<ScanStock["items"][number], "parsed"> &
    Partial<Pick<ScanStock["items"][number], "offers" | "candidate_offers">>)[];
};
type Deal = { id: string; store_id: string; discount_pct: number };
type StoreProfile = { hours: Record<string, unknown> };
const areas = [
  ["26.8467,80.9462", "Hazratganj · 226001"],
  ["26.86,80.98", "Gomti Nagar · 226010"],
  ["26.88,80.94", "Aliganj · 226024"],
];
type Basket = { medicine: Medicine; qty: number }[];
type Alternative = {
  medicine_id: string;
  brand: string;
  min_price: number | null;
};

export default function Home() {
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [location, setLocation] = useState(LUCKNOW);
  const [query, setQuery] = useState("");
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [selected, setSelected] = useState<Medicine | null>(null);
  const [offers, setOffers] = useState<Price[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [alternatives, setAlternatives] = useState<Alternative[]>([]);
  const [basket, setBasket] = useState<Basket>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [activePlan, setActivePlan] = useState(0);
  const [activeStore, setActiveStore] = useState<string | null>(null);
  const [scan, setScan] = useState<ReviewScan | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [manual, setManual] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const [large, setLarge] = useState(false);
  const [contrast, setContrast] = useState(false);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [category, setCategory] = useState("");
  const [categoryList, setCategoryList] = useState<string[]>([]);
  const [searchError, setSearchError] = useState("");
  const [searching, setSearching] = useState(true);
  const [retry, setRetry] = useState(0);
  const [availabilityRevision, setAvailabilityRevision] = useState(0);
  const [status, setStatus] = useState("");
  const [stripResult, setStripResult] = useState<Match["candidates"] | null>(
    null,
  );
  const [profile, setProfile] = useState<StoreProfile | null>(null);
  const [profileError, setProfileError] = useState("");
  const tripVersion = useRef(0);
  const detailVersion = useRef(0);
  const areaPicker = useRef<HTMLSelectElement>(null);
  const [saved, setSaved] = useState<Plan[]>([]);
  const [refill, setRefill] = useState("");
  const [rxFilter, setRxFilter] = useState("all");
  const [priceLimit, setPriceLimit] = useState("");
  const [sortBy, setSortBy] = useState("price");
  const t = copy[lang];

  async function action(work: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let current = true;
    categories()
      .then((values) => {
        if (current) setCategoryList(values);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);
  useEffect(() => {
    let generation = 0;
    let current = true;
    async function refresh() {
      const request = ++generation;
      try {
        const [meds, shops, localDeals, selectedOffers] = await Promise.all([
          search(query.trim() || category, location),
          nearby(location),
          demo ? Promise.resolve([]) : rpc<Deal[]>("deals_near", location),
          selected
            ? prices(selected.medicine_id, location)
            : Promise.resolve([]),
        ]);
        if (!current || generation !== request) return;
        setMedicines(meds);
        setStores(shops);
        setDeals(localDeals);
        setOffers(selectedOffers);
        setSearchError("");
      } catch (error) {
        if (current && generation === request)
          setSearchError(
            error instanceof Error
              ? error.message
              : "Could not load local results.",
          );
      } finally {
        if (current && generation === request) setSearching(false);
      }
    }
    setSearching(true);
    const debounce = setTimeout(() => void refresh(), 200);
    return () => {
      current = false;
      clearTimeout(debounce);
    };
  }, [query, category, location, selected, retry, availabilityRevision]);
  useEffect(() => {
    if (demo || !supabase) return;
    const client = supabase;
    const refresh = () => setAvailabilityRevision((revision) => revision + 1);
    const channel = client
      .channel("availability")
      .on("broadcast", { event: "stock_changed" }, refresh)
      .on("broadcast", { event: "deals_changed" }, refresh)
      .subscribe();
    const poll = setInterval(refresh, 30_000);
    return () => {
      clearInterval(poll);
      void client.removeChannel(channel);
    };
  }, []);
  useEffect(() => {
    setAlternatives([]);
    if (!selected) return;
    let current = true;
    const pending = demo
      ? search("", location).then((catalog) =>
          catalog.filter(
            (m) =>
              m.salt_key === selected.salt_key &&
              m.form === selected.form &&
              m.medicine_id !== selected.medicine_id,
          ),
        )
      : rpc<Alternative[]>("generic_alternatives", {
          medicine_id: selected.medicine_id,
          ...location,
        });
    pending
      .then((items) => {
        if (current) setAlternatives(items);
      })
      .catch(() => {
        if (current) setError("Could not load same-salt alternatives.");
      });
    return () => {
      current = false;
    };
  }, [selected, location]);
  useEffect(() => {
    setProfile(null);
    setProfileError("");
    if (!activeStore || demo) return;
    let current = true;
    rpc<StoreProfile | null>("store_detail", { store_id: activeStore })
      .then((data) => {
        if (current) setProfile(data);
      })
      .catch(() => {
        if (current)
          setProfileError("Additional store details are unavailable.");
      });
    return () => {
      current = false;
    };
  }, [activeStore]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    try {
      const stored = localStorage.getItem("sasta.location");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (
          Number.isFinite(parsed.lat) &&
          Number.isFinite(parsed.lng) &&
          Math.abs(parsed.lat) <= 90 &&
          Math.abs(parsed.lng) <= 180
        )
          setLocation({
            ...LUCKNOW,
            lat: parsed.lat,
            lng: parsed.lng,
            radius_km: [2, 5, 10, 25].includes(parsed.radius_km)
              ? parsed.radius_km
              : LUCKNOW.radius_km,
          });
      }
      if (features.offline)
        setSaved(JSON.parse(localStorage.getItem("sasta.plans") || "[]"));
      if (features.tracker)
        setRefill(localStorage.getItem("sasta.refill") || "");
    } catch {
      setError("Saved settings could not be loaded.");
    }
  }, []);
  function invalidateTrip() {
    tripVersion.current++;
    setPlans([]);
    setActivePlan(0);
    setActiveStore(null);
  }
  function changeLocation(next: typeof LUCKNOW) {
    invalidateTrip();
    setLocation(next);
    setOffers([]);
    setStores([]);
    setDeals([]);
    setScan(
      (previous) =>
        previous && {
          ...previous,
          items: previous.items.map((item) => ({
            ...item,
            offers: [],
            candidate_offers: [],
          })),
        },
    );
    setError("");
    try {
      localStorage.setItem("sasta.location", JSON.stringify(next));
    } catch {
      setStatus("Your location is set for this visit.");
    }
  }
  function addMedicines(medicines: Medicine[]) {
    setBasket((old) => {
      const next = new Map(
        old.map((item) => [item.medicine.medicine_id, item]),
      );
      for (const medicine of medicines) {
        const existing = next.get(medicine.medicine_id);
        next.set(medicine.medicine_id, {
          medicine,
          qty: Math.min(1000, (existing?.qty ?? 0) + 1),
        });
      }
      return [...next.values()];
    });
    invalidateTrip();
  }
  function show(medicine: Medicine) {
    detailVersion.current++;
    setSelected(medicine);
    setOffers([]);
    setInfo("");
  }
  async function uploadPrescription(file: File) {
    const body = new FormData();
    body.append("image", file);
    const params = new URLSearchParams({
      lat: String(location.lat),
      lng: String(location.lng),
      radius_km: String(location.radius_km),
    });
    const result = await api<ApiComponents["schemas"]["ScanStock"]>(
      `/v1/scan/prescription/stock?${params}`,
      body,
    );
    setScan(result);
    setReviewed(false);
    setToken(result.rx_token);
  }
  async function reviewTexts(texts: string[]) {
    if (texts.length > 50 || texts.some((text) => !text || text.length > 300))
      throw new Error(
        "Enter up to 50 medicine names, with at most 300 characters per line.",
      );
    const matches = await api<Match[]>("/v1/match", { texts });
    setToken(null);
    setReviewed(false);
    setScan({
      scan_id: "manual",
      items: matches.map((match, index) => ({
        raw_text: texts[index],
        parsed: { name: texts[index], strength: null, form: null },
        match,
        needs_review: true,
      })),
      warnings: ["Manual entry does not verify a prescription."],
      rx_token: null,
    });
  }
  const duplicate = basket.some((a, index) =>
    basket.some(
      (b, other) =>
        index !== other && a.medicine.salt_key === b.medicine.salt_key,
    ),
  );
  const currentPlan = plans[activePlan];
  const mappedStores = currentPlan
    ? stores.filter((s) =>
        currentPlan.stores.some((p) => p.store_id === s.store_id),
      )
    : offers.length
      ? offers
      : stores;
  const visibleMedicines = medicines.filter(
    (medicine) =>
      (!category || medicine.category === category) &&
      (rxFilter === "all" || medicine.rx_required === (rxFilter === "rx")) &&
      (!priceLimit ||
        (medicine.min_price != null &&
          medicine.min_price <= Number(priceLimit))),
  );
  const orderedOffers = [...offers].sort((a, b) =>
    sortBy === "price" ? a.price - b.price : a.distance_km - b.distance_km,
  );
  const area = `${location.lat},${location.lng}`;
  const selectedStore = mappedStores.find(
    (store) => store.store_id === activeStore,
  );
  return (
    <main className={`${large ? "large" : ""} ${contrast ? "contrast" : ""}`}>
      <a className="skip-link" href="#compare">
        Skip to medicine results
      </a>
      <header>
        <a href="/" className="logo">
          Sasta Dawa<span>Lucknow</span>
        </a>
        <p>{t.tagline}</p>
        {(process.env.NEXT_PUBLIC_SHOP_URL || demo) && (
          <a
            href={
              process.env.NEXT_PUBLIC_SHOP_URL || "http://localhost:3001/shop"
            }
          >
            Shop portal ↗
          </a>
        )}
      </header>
      {demo && (
        <aside className="notice">
          DEMO DATA — simulated medicines, stores and prices.
        </aside>
      )}
      <section className="hero">
        <h1>{t.heading}</h1>
        <p>{t.intro}</p>
        <a className="button secondary" href="#scan">
          {t.scan}
        </a>
        <div className="location-controls">
          <Button
            type="button"
            onClick={() => {
              const unavailable = () => {
                setError("Location unavailable. Choose an area below.");
                areaPicker.current?.focus();
              };
              if (!navigator.geolocation) {
                unavailable();
                return;
              }
              navigator.geolocation.getCurrentPosition(
                ({ coords }) =>
                  changeLocation({
                    ...location,
                    lat: coords.latitude,
                    lng: coords.longitude,
                  }),
                unavailable,
                { timeout: 10000 },
              );
            }}
          >
            {t.useLocation}
          </Button>
          <label>
            {t.area}
            <select
              ref={areaPicker}
              value={areas.some(([value]) => value === area) ? area : "gps"}
              onChange={(event) => {
                const [lat, lng] = event.target.value.split(",").map(Number);
                changeLocation({ ...location, lat, lng });
              }}
            >
              <option value="gps" disabled>
                Current location
              </option>
              {areas.map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      <div className="search-dock">
        <label>
          {t.search}
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Try paracetamol…"
            type="search"
          />
        </label>
        <a href="#basket">
          {t.basket} ({basket.length})
        </a>
      </div>
      {features.accessibility && (
        <nav className="row" aria-label="Accessibility">
          <Button onClick={() => setLang(lang === "en" ? "hi" : "en")}>
            English / हिन्दी
          </Button>
          <Button aria-pressed={large} onClick={() => setLarge(!large)}>
            Large text
          </Button>
          <Button
            aria-pressed={contrast}
            onClick={() => setContrast(!contrast)}
          >
            High contrast
          </Button>
        </nav>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {busy && <p role="status">Working…</p>}
      {status && <p role="status">{status}</p>}
      <nav className="rail" aria-label="Categories">
        {["", ...categoryList].map((value) => (
          <Button
            key={value}
            aria-pressed={category === value}
            onClick={() => setCategory(value)}
          >
            {value || "All categories"}
          </Button>
        ))}
      </nav>
      <section aria-label="Local deals" className="rail">
        {deals.length ? (
          deals.map((deal) => (
            <article key={deal.id}>
              Local deal · {deal.discount_pct}% off
            </article>
          ))
        ) : (
          <p>No active deals in this area. Prices are per catalog pack.</p>
        )}
      </section>
      <section id="compare" aria-busy={searching}>
        <h2>{query || category ? t.compare : t.browse}</h2>
        {searchError && (
          <p role="alert" className="error">
            {searchError}{" "}
            <Button onClick={() => setRetry(retry + 1)}>Retry</Button>
          </p>
        )}
        {searching && <p role="status">Loading medicines…</p>}
        <div className="row">
          <label>
            {t.rxFilter}
            <select
              value={rxFilter}
              onChange={(e) => setRxFilter(e.target.value)}
            >
              <option value="all">All medicines</option>
              <option value="otc">OTC only</option>
              <option value="rx">Prescription only</option>
            </select>
          </label>
          <label>
            {t.maxPrice}
            <input
              type="number"
              min="0"
              value={priceLimit}
              onChange={(e) => setPriceLimit(e.target.value)}
            />
          </label>
          <label>
            {t.distance}
            <select
              value={location.radius_km}
              onChange={(event) =>
                changeLocation({
                  ...location,
                  radius_km: Number(event.target.value),
                })
              }
            >
              {[2, 5, 10, 25].map((radius) => (
                <option key={radius} value={radius}>
                  {radius} km
                </option>
              ))}
            </select>
          </label>
          <label>
            {t.storeOrder}
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="price">Cheapest</option>
              <option value="distance">Nearest</option>
            </select>
          </label>
        </div>
        <div className="grid">
          {!searching &&
            !searchError &&
            visibleMedicines.map((medicine) => (
              <article key={medicine.medicine_id}>
                <span className="pill">
                  {medicine.rx_required ? "Rx · prescription required" : "OTC"}
                </span>
                <h3>
                  <button
                    className="text-button"
                    onClick={() => show(medicine)}
                  >
                    {medicine.brand}
                  </button>
                </h3>
                <p>
                  {medicine.strength} · {medicine.form} · {medicine.pack_size}
                </p>
                <p className="price">
                  {medicine.min_price == null
                    ? "No local stock"
                    : `From ₹${medicine.min_price}`}
                </p>
                <Button onClick={() => addMedicines([medicine])}>
                  {t.add}
                </Button>
              </article>
            ))}
        </div>
        {!searching && !searchError && !visibleMedicines.length && (
          <p>No matches. Try a different search or clear a filter.</p>
        )}
      </section>
      {selected && (
        <section className="panel">
          <h2>{selected.brand}</h2>
          <p>{DISCLAIMER}</p>
          <p>
            {selected.generic_name} · {selected.strength} · {selected.form} ·{" "}
            {selected.pack_size}
          </p>
          <p>
            {selected.rx_required
              ? "Prescription required"
              : "Over the counter"}
          </p>
          {!offers.length && !searching && <p>No local offers available.</p>}
          {orderedOffers.map((offer) => (
            <article key={offer.store_id}>
              <h3>
                {offer.store_name} · ₹{offer.price}
              </h3>
              <p>
                {offer.availability === "low" ? "Low stock" : "In stock"} ·{" "}
                {offer.distance_km.toFixed(1)} km · {ageLabel(offer.updated_at)}
              </p>
              {!!offer.deals.length && (
                <p>
                  Active discounts:{" "}
                  {offer.deals
                    .map((deal) => `${deal.discount_pct}%`)
                    .join(", ")}
                </p>
              )}
              <p>
                Call to confirm.{" "}
                {Date.now() - Date.parse(offer.updated_at) > 3_600_000
                  ? "Stock information may be stale."
                  : ""}
              </p>
            </article>
          ))}
          <h3>Same-salt alternatives</h3>
          {alternatives.map((m) => (
            <p key={m.medicine_id}>
              {m.brand} ·{" "}
              {m.min_price === null ? "Unavailable" : `₹${m.min_price}`} · Ask
              your pharmacist before switching.
            </p>
          ))}
          {!alternatives.length && (
            <p>No matching alternatives found nearby.</p>
          )}
          <Button
            onClick={() =>
              action(async () => {
                const request = detailVersion.current;
                const result = await api<{
                  why_same: string[];
                  ask_your_pharmacist: string[];
                }>(`/v1/medicines/${selected.medicine_id}/generic-explainer`);
                if (request !== detailVersion.current) return;
                setInfo(
                  [...result.why_same, ...result.ask_your_pharmacist].join(" "),
                );
              })
            }
          >
            Why generics?
          </Button>{" "}
          {!selected.rx_required && (
            <Button
              onClick={() =>
                action(async () => {
                  const request = detailVersion.current;
                  const result = await api<{
                    uses: string[];
                    side_effects: string[];
                    precautions: string[];
                    source: string;
                    generated_at: string;
                    disclaimer: string;
                  }>(`/v1/medicines/${selected.medicine_id}/info`);
                  if (request !== detailVersion.current) return;
                  setInfo(
                    `${result.uses.join(" ")} Side effects: ${result.side_effects.join(" ")} ${result.precautions.join(" ")} ${result.disclaimer} Source: ${result.source} · ${result.generated_at}`,
                  );
                })
              }
            >
              OTC information
            </Button>
          )}
          {info && <p>{info}</p>}
        </section>
      )}
      <section id="scan" className="panel">
        <h2>{t.scan}</h2>
        <p>
          The image is processed in memory by this service and sent to OpenAI
          for reading. It is not saved by Sasta Dawa. Review every result.
        </p>
        <label className="row">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          I consent to image processing.
        </label>
        <label>
          Prescription image
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            capture="environment"
            disabled={!consent || busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file) return;
              setScan(null);
              setToken(null);
              void action(() => uploadPrescription(file));
            }}
          />
        </label>
        {features.strip && (
          <>
            <label>
              Strip image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={!consent || busy}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (!file) return;
                  setStripResult(null);
                  void action(async () => {
                    const body = new FormData();
                    body.append("image", file);
                    const result = await api<ApiComponents["schemas"]["Strip"]>(
                      "/v1/scan/strip",
                      body,
                    );
                    setStripResult(result.candidates);
                  });
                }}
              />
            </label>
            {stripResult && (
              <div aria-live="polite">
                <h3>Possible strip matches</h3>
                {stripResult.length ? (
                  <ul>
                    {stripResult.map((candidate, index) => (
                      <li key={`${candidate.medicine_id}-${index}`}>
                        {candidate.brand} · {Math.round(candidate.score * 100)}%
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No match found. Enter the medicine name manually.</p>
                )}
              </div>
            )}
          </>
        )}
        <label>
          Or enter one medicine per line
          <textarea
            value={manual}
            onChange={(e) => setManual(e.target.value)}
          />
        </label>
        <Button
          disabled={!manual.trim() || busy}
          onClick={() =>
            action(() =>
              reviewTexts(
                manual
                  .split("\n")
                  .map((line) => line.trim())
                  .filter(Boolean),
              ),
            )
          }
        >
          Match names
        </Button>
        {scan && (
          <fieldset disabled={busy}>
            <legend className="sr-only">Prescription review</legend>
            <h3>Mandatory review</h3>
            {scan.warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
            {scan.items.map((item, index) => (
              <article key={index}>
                <h4>Medicine {index + 1}</h4>
                <p>
                  {[item.parsed.name, item.parsed.strength, item.parsed.form]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {item.needs_review && (
                  <p>Needs review. Check the name, strength and form.</p>
                )}
                <input
                  aria-label={`Correct medicine ${index + 1}`}
                  value={item.raw_text}
                  onChange={(e) => {
                    const items = [...scan.items];
                    items[index] = {
                      ...item,
                      raw_text: e.target.value,
                      match: {
                        medicine_id: null,
                        candidates: [],
                        confidence: 0,
                      },
                      needs_review: true,
                      offers: [],
                      candidate_offers: [],
                    };
                    setScan({ ...scan, items });
                    setReviewed(false);
                    setToken(null);
                  }}
                />
                <Button
                  onClick={() =>
                    action(async () => {
                      const [match] = await api<Match[]>("/v1/match", {
                        texts: [item.raw_text],
                      });
                      const items = [...scan.items];
                      items[index] = {
                        ...item,
                        match,
                        needs_review: match.medicine_id === null,
                      };
                      setScan({ ...scan, items });
                      setReviewed(false);
                    })
                  }
                >
                  Re-match corrected name
                </Button>
                <label>
                  Catalog match for medicine {index + 1}
                  <select
                    value={item.match.medicine_id || ""}
                    onChange={(e) => {
                      const items = [...scan.items];
                      items[index] = {
                        ...item,
                        offers: [],
                        candidate_offers: [],
                        match: {
                          ...item.match,
                          medicine_id: e.target.value || null,
                        },
                      };
                      setScan({ ...scan, items });
                      setReviewed(false);
                      setToken(null);
                    }}
                  >
                    <option value="">
                      Unmatched — remove or enter a corrected name
                    </option>
                    {item.match.candidates.map((candidate) => (
                      <option
                        key={candidate.medicine_id}
                        value={candidate.medicine_id}
                      >
                        {candidate.brand} · {Math.round(candidate.score * 100)}%
                      </option>
                    ))}
                  </select>
                </label>
                {item.offers?.length || item.candidate_offers?.length ? (
                  <p>
                    {item.offers?.length
                      ? "Nearby offers"
                      : "Top candidate’s offers — verify the match"}
                    :{" "}
                    {(item.offers?.length ? item.offers : item.candidate_offers)
                      ?.map(
                        (offer) =>
                          `₹${offer.price} · ${offer.distance_km.toFixed(1)} km`,
                      )
                      .join(" / ")}
                  </p>
                ) : null}
                <Button
                  onClick={() => {
                    setScan({
                      ...scan,
                      items: scan.items.filter((_, i) => i !== index),
                    });
                    setReviewed(false);
                  }}
                >
                  Remove item
                </Button>
              </article>
            ))}
            <label className="row">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(e) => setReviewed(e.target.checked)}
              />
              I checked every medicine, strength and form.
            </label>
            <Button
              disabled={
                !reviewed ||
                !scan.items.length ||
                scan.items.some((i) => !i.match.medicine_id)
              }
              onClick={() =>
                action(async () => {
                  const reviewedMedicines = await Promise.all(
                    scan.items.map(async (item) => {
                      const candidate = item.match.candidates.find(
                        (match) => match.medicine_id === item.match.medicine_id,
                      );
                      const catalog = await search(
                        candidate?.brand ?? item.raw_text,
                        location,
                      );
                      const medicine = catalog.find(
                        (row) => row.medicine_id === item.match.medicine_id,
                      );
                      if (!medicine)
                        throw new Error(
                          "A reviewed medicine could not be found. Try a corrected name.",
                        );
                      return medicine;
                    }),
                  );
                  addMedicines(reviewedMedicines);
                  setStatus("Reviewed medicines added to your basket.");
                  setScan(null);
                })
              }
            >
              Confirm reviewed list
            </Button>
          </fieldset>
        )}
      </section>
      <section id="basket" className="panel">
        <h2>{t.basket}</h2>
        {basket.map((item) => (
          <div className="row" key={item.medicine.medicine_id}>
            <span>{item.medicine.brand}</span>
            <label>
              Quantity
              <input
                type="number"
                min="1"
                max="1000"
                value={item.qty}
                onChange={(e) => {
                  const qty = Math.max(
                    1,
                    Math.min(1000, Math.trunc(Number(e.target.value))),
                  );
                  setBasket(
                    basket.map((b) => (b === item ? { ...b, qty } : b)),
                  );
                  invalidateTrip();
                }}
              />
            </label>
            <Button
              onClick={() => {
                setBasket(basket.filter((b) => b !== item));
                invalidateTrip();
              }}
            >
              Remove
            </Button>
            {item.medicine.rx_required && (
              <span>Rx: prescription review required at the pharmacy.</span>
            )}
          </div>
        ))}
        {!basket.length && <p>Add medicines to compare a complete trip.</p>}
        {duplicate && (
          <p role="alert">
            Duplicate salt detected. Do not take both without professional
            advice.
          </p>
        )}
        <Button
          disabled={!basket.length || busy}
          onClick={() =>
            action(async () => {
              if (basket.length > 50)
                throw new Error(
                  "Compare up to 50 different medicines at a time.",
                );
              const version = ++tripVersion.current;
              const result = await api<{ plans: Plan[] }>(
                "/v1/basket/optimize",
                {
                  items: basket.map((b) => ({
                    medicine_id: b.medicine.medicine_id,
                    qty: b.qty,
                  })),
                  ...location,
                },
              );
              if (version !== tripVersion.current) return;
              setPlans(result.plans);
              setActivePlan(0);
              setActiveStore(null);
              setStatus(
                result.plans.length
                  ? "Pharmacy plans are ready below."
                  : "No pharmacy plans found in this area.",
              );
            })
          }
        >
          Find cheapest / nearest / balanced plans
        </Button>
        {features.reservations && (
          <Button
            disabled={!currentPlan || !!scan || busy}
            onClick={() =>
              action(async () => {
                if (basket.length !== 1 || !currentPlan?.stores.length)
                  throw new Error("Select one medicine to reserve.");
                const item = basket[0];
                if (item.medicine.rx_required && !token)
                  throw new Error("Scan and review a prescription first.");
                if (
                  !currentPlan.stores[0].items.some(
                    (entry) => entry.medicine_id === item.medicine.medicine_id,
                  )
                )
                  throw new Error(
                    "This pharmacy plan does not include the selected medicine.",
                  );
                const contact = window.prompt("Contact number for pickup");
                if (!contact) return;
                await api("/v1/reservations", {
                  store_id: currentPlan.stores[0].store_id,
                  medicine_id: item.medicine.medicine_id,
                  qty: item.qty,
                  contact,
                  rx_token: token,
                });
                setStatus(
                  "Stock held for 15 minutes. Bring the original prescription.",
                );
              })
            }
          >
            Reserve for pickup
          </Button>
        )}
      </section>
      <section>
        <h2>{t.options}</h2>
        {plans.length > 0 && (
          <nav className="rail" aria-label="Pharmacy plans">
            {plans.map((plan, index) => (
              <Button
                key={plan.plan_id}
                aria-pressed={index === activePlan}
                onClick={() => {
                  setActivePlan(index);
                  setActiveStore(null);
                }}
              >
                {plan.plan_id} · ₹{plan.total}
              </Button>
            ))}
          </nav>
        )}
        {currentPlan && (
          <p>
            ₹{currentPlan.total} · {currentPlan.total_distance_km} km
            straight-line · saves ₹{currentPlan.savings_vs_mrp} vs MRP ·{" "}
            {currentPlan.missing.length
              ? `Missing: ${currentPlan.missing.map((id) => basket.find((item) => item.medicine.medicine_id === id)?.medicine.brand ?? "Medicine").join(", ")}. `
              : "All items covered. "}
            Availability is indicative; quantities are confirmed by the shop.
          </p>
        )}
        <StoreMap
          stores={mappedStores}
          selected={activeStore}
          onSelect={setActiveStore}
        />
        <div className="grid">
          {mappedStores.map((store) => (
            <article
              key={store.store_id}
              className={activeStore === store.store_id ? "selected" : ""}
            >
              <h3>
                <button
                  className="text-button"
                  aria-pressed={activeStore === store.store_id}
                  onClick={() => setActiveStore(store.store_id)}
                >
                  {store.store_name}
                </button>
              </h3>
              <p>
                {store.address} · {store.distance_km.toFixed(1)} km
              </p>
              <p>
                {store.badges.join(" · ")} {store.source === "demo" && "DEMO"}
              </p>
              <p>
                {store.pharmacist_name
                  ? `Pharmacist: ${store.pharmacist_name}`
                  : "Pharmacist details not supplied"}{" "}
                · {store.verified ? "Verified" : "Unverified"}
              </p>
              {store.is_open !== null && (
                <p>{store.is_open ? "Listed as open" : "Listed as closed"}</p>
              )}
              {currentPlan?.stores
                .find((entry) => entry.store_id === store.store_id)
                ?.items.map((item) => (
                  <p key={item.medicine_id}>
                    {basket.find(
                      (entry) =>
                        entry.medicine.medicine_id === item.medicine_id,
                    )?.medicine.brand ?? "Medicine"}{" "}
                    · {item.qty} × ₹{item.price}
                  </p>
                ))}
              {!!deals.filter((deal) => deal.store_id === store.store_id)
                .length && (
                <p>
                  Active discounts:{" "}
                  {deals
                    .filter((deal) => deal.store_id === store.store_id)
                    .map((deal) => `${deal.discount_pct}%`)
                    .join(", ")}
                </p>
              )}
              {store.phone && <a href={`tel:${store.phone}`}>Call</a>}{" "}
              <a
                href={`https://www.openstreetmap.org/directions?to=${store.lat},${store.lng}`}
                target="_blank"
                rel="noreferrer"
              >
                Directions ↗
              </a>
            </article>
          ))}
        </div>
        {selectedStore && (
          <aside className="panel" aria-label="Selected pharmacy details">
            <h3>{selectedStore.store_name}</h3>
            <p>{selectedStore.address}</p>
            {typeof profile?.hours?.text === "string" && (
              <p>{profile.hours.text}</p>
            )}
            {profileError && <p>{profileError}</p>}
            {selectedStore.phone && (
              <a href={`tel:${selectedStore.phone}`}>Call pharmacy</a>
            )}
          </aside>
        )}
        {features.sharing && currentPlan && (
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`Sasta Dawa plan: ₹${currentPlan.total}, ${currentPlan.total_distance_km} km. Call stores to confirm. ${demo ? "DEMO DATA" : ""}`)}`}
          >
            Share on WhatsApp
          </a>
        )}
        {features.offline && (
          <div>
            <Button
              disabled={!plans.length}
              onClick={() => {
                localStorage.setItem("sasta.plans", JSON.stringify(plans));
                setSaved(plans);
              }}
            >
              Save price results on this device
            </Button>
            <Button
              disabled={!saved.length}
              onClick={() => {
                tripVersion.current++;
                setPlans(saved);
                setActivePlan(0);
                setActiveStore(null);
                setStatus("Saved results may be stale. Call to confirm.");
              }}
            >
              Load saved results
            </Button>
            <Button
              onClick={() => {
                localStorage.removeItem("sasta.plans");
                setSaved([]);
              }}
            >
              Delete saved results
            </Button>
          </div>
        )}
        {features.tracker && (
          <label>
            Optional refill reminder date (stored on this device)
            <input
              type="date"
              value={refill}
              onChange={(e) => {
                setRefill(e.target.value);
                localStorage.setItem("sasta.refill", e.target.value);
              }}
            />
            {currentPlan && (
              <span>
                Potential savings this trip: ₹{currentPlan.savings_vs_mrp}
              </span>
            )}
          </label>
        )}
      </section>
      <footer>
        {DISCLAIMER}
        <br />
        No online payments or delivery. Prices and availability come from shop
        records.
      </footer>
    </main>
  );
}
