import { expect, test, type Page } from "@playwright/test";

const PW = "Correct-Horse-42";
let n = 0;
const alertOf = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

async function signUp(page: Page, role = "owner") {
  const email = `${role}.${Date.now()}.${n++}@example.com`;
  const r = await page.request.post("/api/v1/auth/register", {
    headers: { "X-Requested-With": "eos" },
    data: { email, password: PW, full_name: "Nimal Perera", org_name: "Perera Holdings" },
  });
  expect(r.status()).toBe(201);
  return email;
}

test("create a workspace through the UI and land on the dashboard", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "New here? Create a workspace" }).click();
  await page.getByLabel("Full name").fill("Nimal Perera");
  await page.getByLabel("Organisation").fill("Perera Holdings");
  await page.getByLabel("Email").fill(`ui.${Date.now()}@example.com`);
  await page.getByLabel("Password").fill(PW);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading", { name: /Welcome, Nimal/ })).toBeVisible();
  await expect(page.getByText("Daily briefing")).toBeVisible();
  await expect(page.getByText("Not live").first().or(page.getByText("not live").first())).toBeVisible();
});

test("unauthenticated visitors are sent to login; wrong password shows a generic error", async ({ page }) => {
  await page.goto("/wealth");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("wrong-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(alertOf(page)).toContainText("Invalid credentials");
});

test("add an asset and a liability and see net worth", async ({ page }) => {
  await signUp(page);
  await page.goto("/wealth");
  await page.getByRole("tab", { name: "Assets" }).click();
  await page.getByRole("button", { name: /Add asset/ }).click();
  await page.getByLabel("Name *").fill("Colombo apartment");
  await page.getByLabel("Category *").selectOption("real_estate");
  await page.getByLabel("Value *").fill("45000000");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: "Colombo apartment" })).toBeVisible();
  await page.getByRole("tab", { name: "Liabilities" }).click();
  await page.getByRole("button", { name: /Add liability/ }).click();
  await page.getByLabel("Name *").fill("Housing loan");
  await page.getByLabel("Balance *").fill("5000000");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: "Housing loan" })).toBeVisible();
  await page.getByRole("tab", { name: "Overview" }).click();
  await expect(page.getByText("LKR 40,000,000").first()).toBeVisible();
});

test("fixed deposit calculator gives the maturity value", async ({ page }) => {
  await signUp(page);
  await page.goto("/fixed-deposits");
  await page.getByLabel("Deposit (LKR)").fill("1000000");
  await page.getByLabel("Rate % p.a.").fill("10");
  await page.getByLabel("Tenure").selectOption("12");
  await page.getByRole("button", { name: "Calculate" }).click();
  const r = page.getByTestId("fd-result");
  await expect(r).toContainText("LKR 100,000.00");
  await expect(r).toContainText("LKR 1,100,000.00");
  await page.getByRole("tab", { name: "Compare" }).click();
  await expect(page.getByText("No rates to compare")).toBeVisible();
});

test("tax estimator uses the 2025/26 slabs and labels the result an estimate", async ({ page }) => {
  await signUp(page);
  await page.goto("/tax");
  await page.getByLabel("Annual assessable income (LKR)").fill("3500000");
  await page.getByRole("button", { name: "Estimate" }).click();
  const r = page.getByTestId("tax-result");
  await expect(r).toContainText("LKR 198,000");
  await expect(page.getByText("estimate, not a tax obligation")).toBeVisible();
});

test("assistant prepares a meeting, waits for confirmation, then it appears in the calendar", async ({ page }) => {
  await signUp(page);
  await page.goto("/assistant");
  await page.getByLabel("Message the assistant").fill("Schedule a meeting with Kamal tomorrow at 10 AM and remind me 30 minutes before");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByTestId("pending-action")).toContainText("Awaiting your confirmation");
  await expect(page.getByTestId("chat-log")).toContainText("Prepared, not yet created");
  // nothing exists until confirmed
  await page.goto("/secretary");
  await expect(page.getByText("No appointments yet")).toBeVisible();
  await page.goto("/assistant");
  await page.getByTestId("pending-action").getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByTestId("chat-log")).toContainText("Created 'Meeting with Kamal'");
  await page.goto("/secretary");
  await expect(page.getByRole("cell", { name: "Meeting with Kamal" })).toBeVisible();
});

test("markets are labelled as not live and manual entries keep their data mode", async ({ page }) => {
  await signUp(page);
  await page.goto("/markets");
  await expect(page.getByText("Not live market data.")).toBeVisible();
  await page.getByRole("tab", { name: "Enter data" }).click();
  await page.getByRole("button", { name: /Add quote/ }).click();
  await page.getByLabel("Kind *").selectOption("index");
  await page.getByLabel("Symbol / fund *").fill("ASPI");
  await page.getByLabel("Price / value / NAV *").fill("15000.5");
  await page.getByLabel("As of (Sri Lanka time) *").fill("2026-12-04T15:00");
  await page.getByLabel("Data mode *").selectOption("delayed");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: "ASPI", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Market summary" }).click();
  await expect(page.getByText("delayed").first()).toBeVisible();
  await expect(page.getByText("15,000.5").first()).toBeVisible();
});

test("settings: MFA enrolment shows a setup key; language switch translates navigation", async ({ page }) => {
  await signUp(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Set up authenticator" }).click();
  await expect(page.getByTestId("mfa-secret")).toHaveText(/^[A-Z2-7]{32}$/);
  await page.getByLabel("Language", { exact: true }).selectOption("si");
  await expect(page.getByText("උපකරණ පුවරුව").first()).toBeAttached();
});

test("sign out ends the session", async ({ page }) => {
  await signUp(page);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Sign out" }).first().click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("layout does not overflow horizontally on key pages", async ({ page }) => {
  await signUp(page);
  for (const path of ["/dashboard", "/assistant", "/wealth", "/fixed-deposits", "/documents", "/business", "/tax", "/markets", "/secretary"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, `${path} overflows by ${over}px`).toBeLessThanOrEqual(1);
  }
});

test("mobile navigation drawer opens and navigates", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile only");
  await signUp(page);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Tax & Compliance" }).click();
  await expect(page).toHaveURL(/\/tax/);
});

test("document upload rejects a disguised file and accepts a PDF", async ({ page }) => {
  await signUp(page);
  await page.goto("/documents");
  const fileInput = page.getByLabel("File");
  await fileInput.setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("<script>alert(1)</script>") });
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(alertOf(page)).toContainText("does not match");
  await fileInput.setInputFiles({ name: "lease.pdf", mimeType: "application/pdf", buffer: Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(200, 1)]) });
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByText("lease.pdf")).toBeVisible();
});

test("dashboard shows exchange-rate and gold card, and says CSE prices are not live", async ({ page }) => {
  await signUp(page);
  await page.goto("/dashboard");
  const card = page.getByTestId("reference-rates");
  await expect(card).toBeVisible();
  await expect(card).toContainText("Exchange rates (LKR)");
  await expect(card).toContainText("Gold");
  await expect(page.getByTestId("stocks-not-live")).toContainText("authorised CSE data licence");
});
