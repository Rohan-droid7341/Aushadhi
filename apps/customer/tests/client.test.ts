// Owner: Rohan (P2 / freshness presentation tests)
import test from "node:test";
import assert from "node:assert/strict";
import { ageLabel } from "../lib/client";
test("stale timestamps remain visibly stale", () => {
  assert.equal(
    ageLabel("2026-01-01T00:00:00Z", Date.parse("2026-01-01T02:00:00Z")),
    "Updated 2 hr ago",
  );
});
