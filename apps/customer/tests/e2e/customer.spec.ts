// Owner: Rohan (P2 / customer end-to-end journey)
import { test, expect } from "@playwright/test";
test("customer can search demo data and review basket", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("DEMO DATA —")).toBeVisible();
  await page.getByRole("searchbox").fill("Amoxicillin");
  await expect(
    page.getByRole("button", { name: "Demo Amoxicillin 500" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add to basket" }).click();
  await expect(
    page.getByText("Rx: prescription review required"),
  ).toBeVisible();
  await expect(
    page.getByLabel("Prescription image", { exact: true }),
  ).toBeDisabled();
});
