// Owner: Rohan (P2 / customer home, review, basket and results journeys)
"use client";
import dynamic from "next/dynamic";
import { useEffect, useState, useCallback } from "react";
import {
  LUCKNOW,
  DISCLAIMER,
  type Medicine,
  type Price,
  type Store,
  type Scan,
  type Plan,
  type Match,
} from "@sasta/contracts";
import {
  search,
  prices,
  nearby,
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
  const [scan, setScan] = useState<Scan | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [manual, setManual] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const [large, setLarge] = useState(false);
  const [contrast, setContrast] = useState(false);
  const [deals, setDeals] = useState<{ id: string; discount_pct: number }[]>(
    [],
  );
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
  const refresh = useCallback(async () => {
    const [meds, shops] = await Promise.all([
      search(query, location),
      nearby(location),
    ]);
    setMedicines(meds);
    setStores(shops);
    if (selected) setOffers(await prices(selected.medicine_id, location));
  }, [query, location, selected]);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      refresh().catch((e: Error) => current && setError(e.message));
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [refresh]);
  useEffect(() => {
    if (demo || !supabase) return;
    const client = supabase;
    const channel = client
      .channel("availability")
      .on("broadcast", { event: "stock_changed" }, () => {
        refresh().catch((e: Error) => setError(e.message));
      })
      .on("broadcast", { event: "deals_changed" }, () => {
        refresh().catch((e: Error) => setError(e.message));
      })
      .subscribe();
    // Also refresh for midnight expiry and interrupted sockets.
    const timer = setInterval(() => refresh().catch(() => {}), 30_000);
    return () => {
      clearInterval(timer);
      void client.removeChannel(channel);
    };
  }, [refresh]);
  useEffect(() => {
    if (!demo)
      rpc<{ id: string; discount_pct: number }[]>("deals_near", location)
        .then(setDeals)
        .catch(() => {});
  }, [location]);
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
          setLocation({ ...LUCKNOW, lat: parsed.lat, lng: parsed.lng });
      }
      if (features.offline)
        setSaved(JSON.parse(localStorage.getItem("sasta.plans") || "[]"));
      if (features.tracker)
        setRefill(localStorage.getItem("sasta.refill") || "");
    } catch {
      setError("Saved settings could not be loaded.");
    }
  }, []);
  function add(medicine: Medicine) {
    setBasket((old) => {
      const existing = old.find(
        (item) => item.medicine.medicine_id === medicine.medicine_id,
      );
      return existing
        ? old.map((item) =>
            item === existing ? { ...item, qty: item.qty + 1 } : item,
          )
        : [...old, { medicine, qty: 1 }];
    });
    setPlans([]);
  }
  async function show(medicine: Medicine) {
    setSelected(medicine);
    setInfo("");
    setOffers(await prices(medicine.medicine_id, location));
    if (demo) {
      setAlternatives(
        (await search("", location)).filter(
          (m) =>
            m.salt_key === medicine.salt_key &&
            m.form === medicine.form &&
            m.medicine_id !== medicine.medicine_id,
        ),
      );
    } else {
      setAlternatives(
        await rpc("generic_alternatives", {
          medicine_id: medicine.medicine_id,
          ...location,
        }),
      );
    }
  }
  async function reviewTexts(texts: string[]) {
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
  return (
    <main className={`${large ? "large" : ""} ${contrast ? "contrast" : ""}`}>
      <header>
        <a href="/" className="logo">
          Sasta Dawa<span>Lucknow</span>
        </a>
        <p>{t.tagline}</p>
        <a href="http://localhost:3001/shop">Shop portal ↗</a>
      </header>
      {demo && (
        <aside className="notice">
          DEMO DATA — simulated medicines, stores and prices.
        </aside>
      )}
      <section className="hero">
        <span className="eyebrow">MEDICINE FINDER · LUCKNOW</span>
        <h1>
          Your medicine.
          <br />A better price.
        </h1>
        <p>Compare local pharmacies. Check the salt. Call to confirm.</p>
        <label>
          {t.search}
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Try paracetamol…"
            type="search"
          />
        </label>
        <div className="row">
          <Button
            onClick={() =>
              navigator.geolocation.getCurrentPosition(
                (position) => {
                  const next = {
                    ...location,
                    lat: position.coords.latitude,
                    lng: position.coords.longitude,
                  };
                  setLocation(next);
                  localStorage.setItem("sasta.location", JSON.stringify(next));
                },
                () => setError("Location unavailable. Choose an area below."),
              )
            }
          >
            Use my location
          </Button>
          <label>
            Area / pincode
            <select
              onChange={(e) => {
                const [lat, lng] = e.target.value.split(",").map(Number);
                const next = { lat, lng, radius_km: 10 };
                setLocation(next);
                localStorage.setItem("sasta.location", JSON.stringify(next));
              }}
            >
              <option value="26.8467,80.9462">Hazratganj · 226001</option>
              <option value="26.86,80.98">Gomti Nagar · 226010</option>
              <option value="26.88,80.94">Aliganj · 226024</option>
            </select>
          </label>
        </div>
      </section>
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
      <nav className="rail" aria-label="Categories">
        {["All", "Pain relief", "Prescription"].map((category) => (
          <Button
            key={category}
            onClick={() => setQuery(category === "All" ? "" : category)}
          >
            {category}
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
      <section>
        <h2>Compare medicines</h2>
        <div className="row">
          <label>
            Prescription filter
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
            Maximum pack price ₹
            <input
              type="number"
              min="0"
              value={priceLimit}
              onChange={(e) => setPriceLimit(e.target.value)}
            />
          </label>
          <label>
            Store order
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="price">Cheapest</option>
              <option value="distance">Nearest</option>
            </select>
          </label>
        </div>
        <div className="grid">
          {medicines
            .filter(
              (m) =>
                (rxFilter === "all" || m.rx_required === (rxFilter === "rx")) &&
                (!priceLimit ||
                  (m.min_price !== null && m.min_price <= Number(priceLimit))),
            )
            .map((medicine) => (
              <article key={medicine.medicine_id}>
                <span className="pill">
                  {medicine.rx_required ? "Rx · prescription required" : "OTC"}
                </span>
                <h3>
                  <button
                    className="text-button"
                    onClick={() => action(() => show(medicine))}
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
                <Button onClick={() => add(medicine)}>{t.add}</Button>
              </article>
            ))}
        </div>
        {!medicines.length && (
          <p>No matches. Try the salt or a different spelling.</p>
        )}
      </section>
      {selected && (
        <section className="panel">
          <h2>{selected.brand}</h2>
          <p>{DISCLAIMER}</p>
          {[...offers]
            .sort((a, b) =>
              sortBy === "price"
                ? a.price - b.price
                : a.distance_km - b.distance_km,
            )
            .map((offer) => (
              <article key={offer.store_id}>
                <h3>
                  {offer.store_name} · ₹{offer.price}
                </h3>
                <p>
                  {offer.availability} · {offer.distance_km.toFixed(1)} km ·{" "}
                  {ageLabel(offer.updated_at)}
                </p>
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
                const result = await api<{
                  why_same: string[];
                  ask_your_pharmacist: string[];
                }>(`/v1/medicines/${selected.medicine_id}/generic-explainer`);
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
                  const result = await api<{
                    uses: string[];
                    side_effects: string[];
                    precautions: string[];
                    source: string;
                    generated_at: string;
                    disclaimer: string;
                  }>(`/v1/medicines/${selected.medicine_id}/info`);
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
      <section className="panel">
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
              const file = event.target.files?.[0];
              if (!file) return;
              void action(async () => {
                const body = new FormData();
                body.append("image", file);
                const result = await api<Scan>("/v1/scan/prescription", body);
                setScan(result);
                setReviewed(false);
                setToken(result.rx_token);
              });
            }}
          />
        </label>
        {features.strip && (
          <label>
            Strip image
            <input
              type="file"
              accept="image/*"
              disabled={!consent}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file)
                  void action(async () => {
                    const body = new FormData();
                    body.append("image", file);
                    const result = await api<{
                      candidates: Match["candidates"];
                    }>("/v1/scan/strip", body);
                    setInfo(
                      result.candidates
                        .map(
                          (c) => `${c.brand} (${Math.round(c.score * 100)}%)`,
                        )
                        .join(", "),
                    );
                  });
              }}
            />
          </label>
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
            action(() => reviewTexts(manual.split("\n").filter(Boolean)))
          }
        >
          Match names
        </Button>
        {scan && (
          <div>
            <h3>Mandatory review</h3>
            {scan.warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
            {scan.items.map((item, index) => (
              <label key={index}>
                {item.raw_text} {item.needs_review && "— needs review"}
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
                <select
                  value={item.match.medicine_id || ""}
                  onChange={(e) => {
                    const items = [...scan.items];
                    items[index] = {
                      ...item,
                      match: {
                        ...item.match,
                        medicine_id: e.target.value || null,
                      },
                    };
                    setScan({ ...scan, items });
                    setReviewed(false);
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
              </label>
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
                  const catalog = await search("", location);
                  for (const item of scan.items) {
                    const medicine = catalog.find(
                      (m) => m.medicine_id === item.match.medicine_id,
                    );
                    if (!medicine)
                      throw new Error(
                        "Medicine not found in loaded catalog. Search by name.",
                      );
                    add(medicine);
                  }
                  setScan(null);
                })
              }
            >
              Confirm reviewed list
            </Button>
          </div>
        )}
      </section>
      <section className="panel">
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
                    Math.min(1000, Number(e.target.value)),
                  );
                  setBasket(
                    basket.map((b) => (b === item ? { ...b, qty } : b)),
                  );
                  setPlans([]);
                }}
              />
            </label>
            <Button
              onClick={() => {
                setBasket(basket.filter((b) => b !== item));
                setPlans([]);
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
              setPlans(result.plans);
              setActivePlan(0);
            })
          }
        >
          Find cheapest / nearest / balanced plans
        </Button>
        {features.reservations && (
          <Button
            disabled={!currentPlan || !!scan}
            onClick={() =>
              action(async () => {
                if (basket.length !== 1 || !currentPlan?.stores.length)
                  throw new Error("Select one medicine to reserve.");
                const item = basket[0];
                if (item.medicine.rx_required && !token)
                  throw new Error("Scan and review a prescription first.");
                const contact = window.prompt("Contact number for pickup");
                if (!contact) return;
                await api("/v1/reservations", {
                  store_id: currentPlan.stores[0].store_id,
                  medicine_id: item.medicine.medicine_id,
                  qty: item.qty,
                  contact,
                  rx_token: token,
                });
                setInfo(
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
        <h2>Your local options</h2>
        <nav className="rail">
          {plans.map((plan, index) => (
            <Button
              key={plan.plan_id}
              aria-pressed={index === activePlan}
              onClick={() => setActivePlan(index)}
            >
              {plan.plan_id} · ₹{plan.total}
            </Button>
          ))}
        </nav>
        {currentPlan && (
          <p>
            ₹{currentPlan.total} · {currentPlan.total_distance_km} km
            straight-line · saves ₹{currentPlan.savings_vs_mrp} vs MRP ·{" "}
            {currentPlan.missing.length} missing. Availability is indicative;
            quantities are confirmed by the shop.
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
                setPlans(saved);
                setActivePlan(0);
                setInfo("Saved results may be stale. Call to confirm.");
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
