import { test, expect } from "@playwright/test";
test("local demo organization, material reconciliation and invoice review", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Open demo workspace" }).click();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("link", { name: "Create organization", exact: true })
    .click();
  await page.getByLabel("Company name").fill("E2E Textile " + Date.now());
  await page
    .getByRole("button", { name: "Create organization", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await page.goto("/app/vendors?new=1");
  await page.getByLabel("Vendor code").fill("V-TEST");
  await page.getByLabel("Company name").fill("Test Dye Works");
  await page.getByRole("button", { name: "Create vendor" }).click();
  await expect(
    page.getByRole("link", { name: "Test Dye Works" }),
  ).toBeVisible();
  await page.goto("/app/materials?new=1");
  await page.getByLabel("Material code").fill("MAT-TEST");
  await page.getByLabel("Material name").fill("Cotton jersey");
  await page.getByLabel("Category").selectOption("Greige fabric");
  await page
    .locator("select[name=unit_id]")
    .selectOption({ label: "Kilogram (kg)" });
  await page.getByLabel("Standard value").fill("350");
  await page.getByRole("button", { name: "Create material" }).click();
  await expect(page.getByRole("link", { name: "Cotton jersey" })).toBeVisible();
  await page.goto("/app/jobs?new=1");
  await page
    .locator("select[name=vendor_id]")
    .selectOption({ label: "Test Dye Works" });
  await page
    .locator("select[name=process_id]")
    .selectOption({ label: "Dyeing" });
  await page
    .locator("select[name=material_id]")
    .selectOption({ label: "Cotton jersey · kg" });
  await page.getByLabel("Planned quantity").fill("1000");
  await page
    .getByRole("button", { name: "Create job order", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Approve order" }),
  ).toBeVisible();
  const jobUrl = page.url();
  await page.getByRole("button", { name: "Approve order" }).click();
  await expect(
    page.getByRole("heading", { name: "Issue material", exact: true }),
  ).toBeVisible();
  const issue = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Post material issue" }) });
  await issue.getByLabel("Issue quantity").fill("1000");
  await issue.getByRole("button", { name: "Post material issue" }).click();
  await expect(
    page.getByText("1,000 kg", { exact: true }).nth(1),
  ).toBeVisible();
  const receipt = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Post receipt" }) });
  await receipt.getByLabel("Physical quantity").fill("600");
  await receipt.locator("input[name=accepted]").fill("600");
  await receipt.getByRole("button", { name: "Post receipt" }).click();
  await expect(page.getByText("400 kg", { exact: true })).toBeVisible();
  await page.reload();
  await receipt.getByLabel("Physical quantity").fill("320");
  await receipt.locator("input[name=accepted]").fill("320");
  await receipt.getByRole("button", { name: "Post receipt" }).click();
  await expect(page.getByText("80 kg", { exact: true })).toBeVisible();
  await page
    .getByLabel("Completion confirmation / reason")
    .fill("All material movements recorded");
  await page
    .getByRole("button", { name: "Confirm completion and reconcile" })
    .click();
  await expect(page.getByText("30 kg", { exact: true })).toBeVisible();
  await expect(
    page.getByText("₹10,500.00", { exact: true }).first(),
  ).toBeVisible();
  const invoice = page.locator("form").filter({
    has: page.getByRole("button", { name: "Record invoice and match" }),
  });
  await invoice.getByLabel("Invoice number").fill("INV-TEST-1");
  await invoice.getByLabel("Billed quantity").fill("1000");
  await invoice
    .getByRole("button", { name: "Record invoice and match" })
    .click();
  await expect(
    page.getByText("₹3,600.00", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("link", { name: /EX-/ }).last().click();
  await page.getByLabel("Review status").selectOption("under_review");
  await page
    .getByLabel("Review or resolution notes")
    .fill("Investigating with vendor");
  await page.getByRole("button", { name: "Update review" }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await page.goto(jobUrl);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Job order PDF" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await page.goto("/app/reconciliation");
  const report = page.waitForEvent("download");
  await page.getByRole("link", { name: "Excel" }).click();
  expect((await report).suggestedFilename()).toMatch(/\.xlsx$/);

  await page.goto("/app/imports");
  await page.locator("input[type=file]").setInputFiles({
    name: "vendors.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Vendor code,Company name,City\nV-IMPORT,Imported Vendor,Ludhiana\n",
    ),
  });
  await page.getByRole("button", { name: "Preview spreadsheet" }).click();
  await expect(page.getByText("Map spreadsheet columns")).toBeVisible();
  await page
    .getByRole("button", { name: "Validate and import 1 rows" })
    .click();
  await expect(page.getByText("1 records imported.")).toBeVisible();
  await page.goto("/app/vendors");
  await expect(
    page.getByRole("link", { name: "Imported Vendor" }),
  ).toBeVisible();
  await page.goto("/app/documents");
  await page.locator("input[type=file]").setInputFiles({
    name: "evidence.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("reference,reason\nTEST,Review evidence\n"),
  });
  await page.getByRole("button", { name: "Upload document" }).click();
  await expect(page.getByText("Document uploaded.")).toBeVisible();
  const evidence = page.waitForEvent("download");
  await page.getByRole("link", { name: "evidence.csv" }).click();
  expect((await evidence).suggestedFilename()).toBe("evidence.csv");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/dashboard");
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/dashboard-mobile.png",
    fullPage: true,
  });
});
