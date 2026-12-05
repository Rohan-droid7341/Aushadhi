// Owner: Vinayak (P4 / shop auth, onboarding, stock, billing and reports)
"use client";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { LUCKNOW, type Medicine } from "@sasta/contracts";
import { client, rpc, rows, supabase } from "../../lib/client";
import { parseStockCSV, exportCSV, type StockRow } from "../../lib/csv";

type Store = {
  id: string;
  name: string;
  address: string;
  pharmacist_name: string;
  phone: string;
};
type Batch = {
  id: string;
  medicine_id: string;
  batch_no: string;
  expiry_date: string;
  selling_price: number;
};
type Stock = {
  medicine_id: string;
  qty: number;
  best_price: number;
  nearest_expiry: string;
  updated_at: string;
};
type Invoice = {
  id: string;
  invoice_no: number;
  subtotal: number;
  total: number;
  discount: number;
  payment_mode: string;
  created_at: string;
  items: {
    medicine_id: string;
    qty: number;
    rate: number;
    line_total: number;
  }[];
};
type Reservation = {
  id: string;
  medicine_id: string;
  qty: number;
  status: string;
  expires_at: string;
};

function fields(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form).entries());
}
function Field({
  name,
  label,
  type = "text",
  value,
  required = true,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string | number;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        step={type === "number" ? "any" : undefined}
      />
    </label>
  );
}
export default function Shop() {
  const [session, setSession] = useState<Session | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [storeId, setStoreId] = useState("");
  const [catalog, setCatalog] = useState<Medicine[]>([]);
  const [stock, setStock] = useState<Stock[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [expiring, setExpiring] = useState<Batch[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [reports, setReports] = useState<Invoice[]>([]);
  const [privateData, setPrivateData] = useState({ licence_no: "", gstin: "" });
  const [cart, setCart] = useState<{ medicine_id: string; qty: number }[]>([]);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [csv, setCsv] = useState<{ rows: StockRow[]; errors: string[] } | null>(
    null,
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("Inventory");
  const selectedStore = stores.find((s) => s.id === storeId);
  const name = (id: string) =>
    catalog.find((m) => m.medicine_id === id)?.brand || id;
  const rx = cart.some(
    (i) => catalog.find((m) => m.medicine_id === i.medicine_id)?.rx_required,
  );

  async function action(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  const refresh = useCallback(async () => {
    if (!storeId) return;
    const [stockRows, batchRows, alerts, secrets] = await Promise.all([
      rows<Stock>("store_stock", storeId),
      rows<Batch>("batches", storeId),
      rpc<Batch[]>("list_expiring", { store_id: storeId, days: 30 }),
      rows<{ licence_no: string; gstin: string }>("store_private", storeId),
    ]);
    setStock(stockRows);
    setBatches(batchRows);
    setExpiring(alerts);
    setPrivateData(secrets[0] || { licence_no: "", gstin: "" });
    if (process.env.NEXT_PUBLIC_ENABLE_RESERVATIONS === "true")
      setReservations(await rows("reservations", storeId));
    if (process.env.NEXT_PUBLIC_ENABLE_REPORTS === "true")
      setReports(await rows("invoices", storeId));
  }, [storeId]);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_, value) => {
      setSession(value);
      if (!value) {
        setStores([]);
        setStoreId("");
        setCart([]);
        setInvoice(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (session)
      rows<Store>("stores")
        .then((data) => {
          setStores(data);
          setStoreId((current) => current || data[0]?.id || "");
        })
        .catch((e: Error) => setError(e.message));
  }, [session]);
  useEffect(() => {
    refresh().catch((e: Error) => setError(e.message));
  }, [refresh]);
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => {
      rpc<Medicine[]>("search_medicines", { ...LUCKNOW, q: query, lim: 100 })
        .then(setCatalog)
        .catch((e: Error) => setError(e.message));
    }, 150);
    return () => clearTimeout(timer);
  }, [session, query]);
  return (
    <main>
      <header>
        <h1>
          Sasta Dawa <small>Shop portal / दुकान</small>
        </h1>
        {session && (
          <button
            onClick={() =>
              action(async () => {
                await client().auth.signOut();
              })
            }
          >
            Sign out
          </button>
        )}
      </header>
      {!supabase && (
        <aside>
          Local setup: start Supabase, then copy its API URL and anon key into{" "}
          <code>apps/shop/.env.local</code>. Restart this app. Customer demo
          search runs without credentials.
        </aside>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {busy && <p role="status">Working…</p>}
      {!session ? (
        <section>
          <h2>Shopkeeper sign in / प्रवेश</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = fields(e.currentTarget);
              void action(async () => {
                const { error } = await client().auth.signInWithPassword({
                  email: String(data.email),
                  password: String(data.password),
                });
                if (error) throw error;
              });
            }}
          >
            <Field name="email" label="Email" type="email" />
            <Field name="password" label="Password" type="password" />
            <button disabled={busy || !supabase}>Sign in</button>
            <button
              type="button"
              disabled={busy || !supabase}
              onClick={(e) => {
                const form = e.currentTarget.form;
                if (!form || !form.reportValidity()) return;
                const data = fields(form);
                void action(async () => {
                  const { error } = await client().auth.signUp({
                    email: String(data.email),
                    password: String(data.password),
                  });
                  if (error) throw error;
                  setMessage(
                    "Account created. Check your email if confirmation is enabled.",
                  );
                });
              }}
            >
              Create account
            </button>
          </form>
        </section>
      ) : (
        <>
          <label>
            Your store
            <select
              value={storeId}
              onChange={(e) => {
                setStoreId(e.target.value);
                setCart([]);
                setInvoice(null);
              }}
            >
              <option value="">Choose a store</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <details open={!stores.length}>
            <summary>Onboard a store / दुकान जोड़ें</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = fields(e.currentTarget);
                void action(async () => {
                  const id = await rpc<string>("onboard_store", {
                    ...data,
                    lat: Number(data.lat),
                    lng: Number(data.lng),
                    hours: {},
                  });
                  setStores(await rows("stores"));
                  setStoreId(id);
                  setMessage(
                    "Store created. An admin can verify your profile.",
                  );
                });
              }}
            >
              <Field name="name" label="Store name" />
              <Field name="address" label="Address" />
              <Field name="pincode" label="Pincode" />
              <Field name="phone" label="Phone" type="tel" />
              <Field
                name="lat"
                label="Map latitude"
                type="number"
                value={LUCKNOW.lat}
              />
              <Field
                name="lng"
                label="Map longitude"
                type="number"
                value={LUCKNOW.lng}
              />
              <Field name="pharmacist_name" label="Pharmacist name" />
              <Field name="licence_no" label="Drug licence (private)" />
              <Field
                name="gstin"
                label="GSTIN (private, optional)"
                required={false}
              />
              <button disabled={busy}>Create store</button>
            </form>
          </details>
          {storeId && (
            <>
              <nav>
                {[
                  "Inventory",
                  "Quick sell",
                  "CSV import",
                  "Prices & deals",
                  "Reservations",
                  "Reports",
                ]
                  .filter(
                    (item) =>
                      (item !== "Reservations" ||
                        process.env.NEXT_PUBLIC_ENABLE_RESERVATIONS ===
                          "true") &&
                      (item !== "Reports" ||
                        process.env.NEXT_PUBLIC_ENABLE_REPORTS === "true"),
                  )
                  .map((item) => (
                    <button
                      key={item}
                      aria-pressed={tab === item}
                      onClick={() => setTab(item)}
                    >
                      {item}
                    </button>
                  ))}
              </nav>
              <label>
                Find medicine / दवा खोजें
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Brand or salt"
                />
              </label>
              <datalist id="medicines">
                {catalog.map((m) => (
                  <option key={m.medicine_id} value={m.medicine_id}>
                    {m.brand}
                  </option>
                ))}
              </datalist>
              {tab === "Inventory" && (
                <section>
                  <h2>Inventory / स्टॉक</h2>
                  <div className="table">
                    <table>
                      <thead>
                        <tr>
                          <th>Medicine</th>
                          <th>Qty</th>
                          <th>Best price</th>
                          <th>Nearest expiry</th>
                          <th>Updated</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stock.map((s) => (
                          <tr key={s.medicine_id}>
                            <td>{name(s.medicine_id)}</td>
                            <td>
                              {s.qty}
                              {s.qty <= 5 && " · LOW"}
                            </td>
                            <td>₹{s.best_price}</td>
                            <td>{s.nearest_expiry}</td>
                            <td>{new Date(s.updated_at).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!stock.length && <p>No stock yet. Add a purchase below.</p>}
                  <h3>Expiry alerts</h3>
                  {expiring.map((b) => (
                    <p key={b.id}>
                      {name(b.medicine_id)} · {b.batch_no} · {b.expiry_date}
                    </p>
                  ))}
                  <h3>Add purchase / खरीद जोड़ें</h3>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = fields(e.currentTarget);
                      void action(async () => {
                        await rpc("add_stock", {
                          ...data,
                          store_id: storeId,
                          qty: Number(data.qty),
                          purchase_price: Number(data.purchase_price),
                          selling_price: Number(data.selling_price),
                          mrp: Number(data.mrp),
                        });
                        await refresh();
                        setMessage("Purchase recorded. Stock updated.");
                      });
                    }}
                  >
                    <label>
                      Medicine
                      <select name="medicine_id" required>
                        {catalog.map((m) => (
                          <option key={m.medicine_id} value={m.medicine_id}>
                            {m.brand}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field name="batch_no" label="Batch number" />
                    <Field name="expiry" label="Expiry date" type="date" />
                    <Field name="qty" label="Packs purchased" type="number" />
                    <Field
                      name="purchase_price"
                      label="Purchase price per pack"
                      type="number"
                    />
                    <Field
                      name="selling_price"
                      label="Selling price per pack"
                      type="number"
                    />
                    <Field name="mrp" label="MRP per pack" type="number" />
                    <button disabled={busy}>Add stock</button>
                  </form>
                  <h3>Stock adjustment (append-only)</h3>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = fields(e.currentTarget);
                      void action(async () => {
                        await rpc("adjust_stock", {
                          store_id: storeId,
                          batch_id: data.batch_id,
                          qty: Number(data.qty),
                        });
                        await refresh();
                      });
                    }}
                  >
                    <label>
                      Batch
                      <select name="batch_id">
                        {batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {name(b.medicine_id)} · {b.batch_no}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field
                      name="qty"
                      label="Signed quantity adjustment"
                      type="number"
                    />
                    <button disabled={busy}>Record adjustment</button>
                  </form>
                </section>
              )}
              {tab === "Quick sell" && (
                <section>
                  <h2>Quick sell / बिक्री</h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (catalog.length === 1) {
                        setCart((old) => [
                          ...old,
                          { medicine_id: catalog[0].medicine_id, qty: 1 },
                        ]);
                        setQuery("");
                      } else
                        setError(
                          "Choose a unique barcode match before adding.",
                        );
                    }}
                  >
                    <label>
                      USB barcode or exact medicine name
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        autoComplete="off"
                      />
                    </label>
                    <button>Add unique match</button>
                  </form>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = fields(e.currentTarget);
                      setCart((old) => [
                        ...old,
                        {
                          medicine_id: String(data.medicine_id),
                          qty: Number(data.qty),
                        },
                      ]);
                    }}
                  >
                    <label>
                      Medicine
                      <select name="medicine_id" required>
                        {catalog.map((m) => (
                          <option key={m.medicine_id} value={m.medicine_id}>
                            {m.brand}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field
                      name="qty"
                      label="Quantity (packs)"
                      type="number"
                      value={1}
                    />
                    <button>Add to sale</button>
                  </form>
                  {cart.map((item, i) => (
                    <p key={i}>
                      {name(item.medicine_id)} × {item.qty}{" "}
                      <button
                        onClick={() => setCart(cart.filter((_, n) => n !== i))}
                      >
                        Remove
                      </button>
                    </p>
                  ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = fields(e.currentTarget);
                      void action(async () => {
                        const result = await rpc<Invoice>("create_invoice", {
                          store_id: storeId,
                          items: cart,
                          payment_mode: data.payment_mode,
                          customer: null,
                          discount: Number(data.discount),
                          rx_details: rx
                            ? {
                                verified_by: data.verified_by,
                                reference: data.reference,
                              }
                            : null,
                        });
                        setInvoice(result);
                        setCart([]);
                        await refresh();
                        setMessage("Sale complete.");
                      });
                    }}
                  >
                    <label>
                      Payment mode
                      <select name="payment_mode">
                        <option>cash</option>
                        <option>upi</option>
                        <option>card</option>
                      </select>
                    </label>
                    <Field
                      name="discount"
                      label="Invoice discount ₹"
                      type="number"
                      value={0}
                    />
                    {rx && (
                      <aside>
                        <strong>
                          Rx-only: inspect the original prescription before
                          selling.
                        </strong>
                        <Field
                          name="verified_by"
                          label="Verifying pharmacist"
                        />
                        <Field
                          name="reference"
                          label="Prescription record reference (not image)"
                        />
                      </aside>
                    )}
                    <button disabled={busy || !cart.length}>
                      Complete atomic sale
                    </button>
                  </form>
                </section>
              )}
              {tab === "CSV import" && (
                <section>
                  <h2>CSV dry-run / आयात</h2>
                  <p>
                    Headers:
                    medicine_id,batch_no,expiry,qty,purchase_price,selling_price,mrp
                  </p>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    aria-label="Stock CSV"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file)
                        void file
                          .text()
                          .then((text) => setCsv(parseStockCSV(text)));
                    }}
                  />
                  {csv && (
                    <>
                      <p>
                        {csv.rows.length} valid rows; {csv.errors.length}{" "}
                        errors. No data has been written.
                      </p>
                      {csv.errors.map((e, i) => (
                        <p key={i} className="error">
                          {e}
                        </p>
                      ))}
                      <button
                        disabled={
                          busy || !!csv.errors.length || !csv.rows.length
                        }
                        onClick={() =>
                          action(async () => {
                            await rpc("add_stock_bulk", {
                              rows: csv.rows.map((r) => ({
                                ...r,
                                store_id: storeId,
                              })),
                            });
                            setCsv(null);
                            await refresh();
                            setMessage("CSV imported atomically.");
                          })
                        }
                      >
                        Confirm import
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => {
                      const url = URL.createObjectURL(
                        new Blob([exportCSV(stock)], { type: "text/csv" }),
                      );
                      const link = document.createElement("a");
                      link.href = url;
                      link.download = "stock.csv";
                      link.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Export stock CSV
                  </button>
                </section>
              )}
              {tab === "Prices & deals" && (
                <section>
                  <h2>Prices & deals</h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = fields(e.currentTarget);
                      void action(async () => {
                        await rpc("set_price", {
                          store_id: storeId,
                          batch_id: data.batch_id,
                          price: Number(data.price),
                        });
                        await refresh();
                        setMessage("Price updated.");
                      });
                    }}
                  >
                    <label>
                      Batch
                      <select name="batch_id">
                        {batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {name(b.medicine_id)} · {b.batch_no} · ₹
                            {b.selling_price}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field
                      name="price"
                      label="New selling price"
                      type="number"
                    />
                    <button disabled={busy}>Update price</button>
                  </form>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = fields(e.currentTarget);
                      void action(async () => {
                        await rpc("create_deal", {
                          store_id: storeId,
                          medicine_id: data.medicine_id,
                          category: null,
                          discount_pct: Number(data.discount_pct),
                          valid_from: new Date(
                            String(data.valid_from),
                          ).toISOString(),
                          valid_to: new Date(
                            String(data.valid_to),
                          ).toISOString(),
                        });
                        setMessage(
                          "Deal published. Best active percentage discount applies; discounts do not stack.",
                        );
                      });
                    }}
                  >
                    <label>
                      Medicine
                      <select name="medicine_id">
                        {catalog.map((m) => (
                          <option key={m.medicine_id} value={m.medicine_id}>
                            {m.brand}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field
                      name="discount_pct"
                      label="Discount %"
                      type="number"
                    />
                    <Field
                      name="valid_from"
                      label="Start"
                      type="datetime-local"
                    />
                    <Field name="valid_to" label="End" type="datetime-local" />
                    <button disabled={busy}>Publish deal</button>
                  </form>
                </section>
              )}
              {tab === "Reservations" && (
                <section>
                  <h2>Pickup holds</h2>
                  {reservations.map((r) => (
                    <article key={r.id}>
                      {name(r.medicine_id)} × {r.qty} · {r.status} · expires{" "}
                      {r.expires_at}
                      {r.status === "pending" && (
                        <button
                          onClick={() =>
                            action(async () => {
                              await rpc("release_reservation", {
                                reservation_id: r.id,
                                expired: false,
                              });
                              await refresh();
                            })
                          }
                        >
                          Cancel & release
                        </button>
                      )}
                      {r.status === "pending" && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            action(async () => {
                              const verified_by = window.prompt(
                                "Pharmacist verifying pickup prescription (leave empty for OTC)",
                              );
                              const reference = verified_by
                                ? window.prompt("Prescription record reference")
                                : "";
                              const result = await rpc<Invoice>(
                                "confirm_reservation",
                                {
                                  reservation_id: r.id,
                                  payment_mode: "cash",
                                  rx_details:
                                    verified_by && reference
                                      ? { verified_by, reference }
                                      : null,
                                },
                              );
                              setInvoice(result);
                              await refresh();
                            })
                          }
                        >
                          Confirm pickup & bill
                        </button>
                      )}
                    </article>
                  ))}
                </section>
              )}
              {tab === "Reports" && (
                <section>
                  <h2>Daily sales</h2>
                  <p>
                    Today: ₹
                    {reports
                      .filter(
                        (i) =>
                          new Date(i.created_at).toDateString() ===
                          new Date().toDateString(),
                      )
                      .reduce((sum, i) => sum + Number(i.total), 0)
                      .toFixed(2)}
                  </p>
                  {reports.map((i) => (
                    <p key={i.id}>
                      #{i.invoice_no} · {i.created_at} · ₹{i.total}
                    </p>
                  ))}
                </section>
              )}
            </>
          )}
        </>
      )}
      {invoice && (
        <section id="invoice">
          <h2>{selectedStore?.name}</h2>
          <p>
            {selectedStore?.address}
            <br />
            {selectedStore?.phone}
          </p>
          <p>
            Licence: {privateData.licence_no} · GSTIN:{" "}
            {privateData.gstin || "Not supplied"}
            <br />
            Pharmacist: {selectedStore?.pharmacist_name}
          </p>
          <h3>Invoice #{invoice.invoice_no}</h3>
          <p>{new Date(invoice.created_at).toLocaleString()}</p>
          {invoice.items.map((i, n) => (
            <p key={n}>
              {name(i.medicine_id)} × {i.qty} @ ₹{i.rate} = ₹{i.line_total}
            </p>
          ))}
          <p>
            Subtotal ₹{invoice.subtotal}
            <br />
            Discount ₹{invoice.discount}
            <br />
            <strong>Total ₹{invoice.total}</strong>
            <br />
            Paid by {invoice.payment_mode}
          </p>
          <p>Billing-lite receipt. GST computation is not configured.</p>
          <button onClick={() => window.print()}>Print 80 mm invoice</button>
        </section>
      )}
      <footer>
        Stock is an append-only ledger. Prices are per catalog pack. Confirm
        billing and scheduled-drug record requirements with a licensed
        pharmacist before real use.
      </footer>
    </main>
  );
}
