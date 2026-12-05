// Owner: Vinayak (P4 / CSV edge cases)
import test from "node:test";
import assert from "node:assert/strict";
import { parseStockCSV, exportCSV } from "../lib/csv";
test("bad rows are reported, not silently imported", () => {
  const result = parseStockCSV(
    "medicine_id,batch_no,expiry,qty,purchase_price,selling_price,mrp\nbad,B1,2099-01-01,-1,1,12,10",
  );
  assert.equal(result.rows.length, 0);
  assert.equal(result.errors.length, 1);
});
test("quoted fields survive CSV parsing", () => {
  const result = parseStockCSV(
    'medicine_id,batch_no,expiry,qty,purchase_price,selling_price,mrp\n10000000-0000-4000-8000-000000000001,"B,1",2099-01-01,2,1,2,3',
  );
  assert.equal(result.errors.length, 0);
  assert.equal(result.rows[0].batch_no, "B,1");
});
test("spreadsheet formulas are escaped on export", () => {
  assert.match(exportCSV([{ brand: "=1+1" }]), /'=1\+1/);
});
