// Customer-facing search of the bundled reference medicine dataset.
import { Suspense } from "react";
import CatalogSearch from "./search";

export const metadata = { title: "Medicine catalog — Sasta Dawa" };

export default function CatalogPage() {
  return (
    <Suspense
      fallback={
        <main>
          <h1>Medicine catalog</h1>
        </main>
      }
    >
      <CatalogSearch />
    </Suspense>
  );
}
