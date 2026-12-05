// Owner: Vinayak (P4 / validated CSV dry-run and safe export)
import Papa from "papaparse";
import { z } from "zod";
export const stockRow = z
  .object({
    medicine_id: z.string().uuid(),
    batch_no: z.string().trim().min(1),
    expiry: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(
        (value) =>
          Number.isFinite(Date.parse(value)) &&
          value >= new Date().toISOString().slice(0, 10),
        "Expiry must be a future ISO date",
      ),
    qty: z.coerce.number().int().positive().max(1_000_000),
    purchase_price: z.coerce.number().nonnegative(),
    selling_price: z.coerce.number().nonnegative(),
    mrp: z.coerce.number().nonnegative(),
  })
  .refine((row) => row.selling_price <= row.mrp, "Selling price exceeds MRP");
export type StockRow = z.infer<typeof stockRow>;
export function parseStockCSV(text: string) {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (value) => value.trim(),
  });
  const errors = parsed.errors.map(
    (e) => `Row ${(e.row ?? 0) + 2}: ${e.message}`,
  );
  const valid: StockRow[] = [];
  for (const [index, row] of parsed.data.entries()) {
    const result = stockRow.safeParse(row);
    if (result.success) valid.push(result.data);
    else
      errors.push(
        `Row ${index + 2}: ${result.error.issues.map((e) => `${e.path.join(".")} ${e.message}`).join("; ")}`,
      );
  }
  if (valid.length > 1000) errors.push("Maximum 1000 rows per import");
  if (!parsed.data.length) errors.push("CSV contains no data rows");
  return { rows: valid, errors };
}
export function exportCSV(data: object[]) {
  return Papa.unparse(data, { escapeFormulae: true });
}
