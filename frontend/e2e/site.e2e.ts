import { test, expect } from "@playwright/test";

test("landing page links to about, sign in and sign up", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));

  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: /Know the risk/ })
  ).toBeVisible();

  await page.getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "About", exact: true }).click();
  await expect(page).toHaveURL(/#\/about$/);
  await expect(page.getByRole("heading", { name: "Chandu Siripi" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hemanth Kondakinda" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Connect on LinkedIn" }).first()
  ).toHaveAttribute("href", "https://www.linkedin.com/in/siripi-chandu/");

  expect(errors).toEqual([]);
});

test("visitor can create an account, sign out and sign back in", async ({ page }) => {
  await page.goto("/#/signup");

  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByText("Enter your full name.")).toBeVisible();

  await page.getByLabel("Full name").fill("Test Analyst");
  await page.getByLabel("Work email").fill("analyst@example.com");
  await page.getByLabel("Password", { exact: true }).fill("Sup3r-secret!");
  await page.getByLabel(/I agree/).check();
  await page.getByRole("button", { name: "Create account", exact: true }).click();

  await expect(page).toHaveURL(/#\/app$/);
  await expect(
    page.getByRole("heading", { name: "Business overview", exact: true })
  ).toBeVisible();
  await expect(page.getByText("Test Analyst")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/#\/$/);

  await page.goto("/#/signin");
  await page.getByLabel("Email", { exact: true }).fill("analyst@example.com");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Incorrect email or password.");

  await page.getByLabel("Password", { exact: true }).fill("Sup3r-secret!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/#\/app$/);
});

test("guests still see Sign in on the landing page and can reach it", async ({ page }) => {
  await page.goto("/#/signin");
  await page.getByRole("button", { name: "Continue as guest", exact: true }).click();
  await expect(page).toHaveURL(/#\/app$/);

  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Open dashboard" })).toBeVisible();

  await nav.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/#\/signin$/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});
