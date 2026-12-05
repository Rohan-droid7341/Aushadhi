"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { ApiComponents } from "@sasta/contracts";
import { api } from "../../lib/client";

type Medicine = ApiComponents["schemas"]["CatalogMedicine"];
type SearchResponse =
  { term: string; results: Medicine[] } | { term: string; error: string };

export default function CatalogSearch() {
  const params = useSearchParams();
  const [query, setQuery] = useState(() =>
    (params.get("q") ?? "").slice(0, 100),
  );
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [retry, setRetry] = useState(0);
  const term = query.trim();
  const ready = term.length >= 2;
  const current = response?.term === term ? response : null;
  const pending = ready && !current;

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const results = await api<Medicine[]>(
          `/v1/catalog/search?${new URLSearchParams({ q: term })}`,
          undefined,
          controller.signal,
        );
        if (!controller.signal.aborted) setResponse({ term, results });
      } catch (error) {
        if (!controller.signal.aborted)
          setResponse({
            term,
            error:
              error instanceof Error ? error.message : "Catalog search failed.",
          });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ready, term, retry]);

  return (
    <main lang="en">
      <header>
        <Link href="/" className="logo">
          Sasta Dawa<span>Lucknow</span>
        </Link>
        <Link href="/#compare">Compare pharmacy offers</Link>
      </header>
      <section className="hero">
        <h1>Medicine catalog</h1>
        <p>
          Look up brand names, ingredients, and manufacturers. Catalog entries
          do not confirm local stock or a pharmacy price.
        </p>
      </section>
      <div className="search-dock">
        <label>
          Search the medicine catalog
          <input
            type="search"
            value={query}
            maxLength={100}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Try Augmentin 625 or paracetamol"
          />
        </label>
      </div>
      <section aria-label="Medicine catalog results" aria-busy={pending}>
        {!ready && <p>Enter at least two characters to search the catalog.</p>}
        {pending && <p role="status">Searching the catalog…</p>}
        {ready && current && "error" in current && (
          <p role="alert" className="error">
            {current.error}{" "}
            <button
              type="button"
              className="button"
              onClick={() => {
                setResponse(null);
                setRetry((old) => old + 1);
              }}
            >
              Retry
            </button>
          </p>
        )}
        {ready &&
          current &&
          "results" in current &&
          (current.results.length ? (
            <>
              <p role="status">Showing {current.results.length} matches.</p>
              <div className="grid">
                {current.results.map((medicine) => (
                  <article key={medicine.medicine_id}>
                    <h2 className="catalog-name">{medicine.brand}</h2>
                    <p>
                      {[medicine.strength, medicine.form, medicine.pack_size]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <details className="map-details">
                      <summary>Product details</summary>
                      {medicine.manufacturer && (
                        <p>Manufacturer: {medicine.manufacturer}</p>
                      )}
                      {!!medicine.composition.length && (
                        <>
                          <h3>Listed ingredients</h3>
                          <ul>
                            {medicine.composition.map((ingredient, index) => (
                              <li key={index}>
                                {[ingredient.salt, ingredient.strength]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      {medicine.mrp != null && (
                        <p>
                          Source-listed MRP per pack: ₹{medicine.mrp.toFixed(2)}
                        </p>
                      )}
                      <p>
                        Confirm pack details and prescription requirements with
                        a pharmacist.
                      </p>
                      <Link
                        href={`/?q=${encodeURIComponent(medicine.brand)}#compare`}
                      >
                        Check pharmacy offers
                      </Link>
                    </details>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <p role="status">
              No catalog matches. Try a shorter name or a different spelling.
            </p>
          ))}
      </section>
      <footer>
        Source:{" "}
        <a href="https://github.com/junioralive/Indian-Medicine-Dataset">
          Indian Medicine Dataset
        </a>{" "}
        · © 2024 JuniorAlive · MIT. Discontinued entries are excluded.
      </footer>
    </main>
  );
}
