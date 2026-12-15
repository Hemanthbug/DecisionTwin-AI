import {
  test,
  expect,
  type Page,
} from "@playwright/test";


async function openDashboard(page: Page) {

  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      name: "Business overview",
      exact: true,
    })
  ).toBeVisible();

  await expect(
    page.getByLabel("Product", {
      exact: true,
    })
  ).toHaveValue("84077");
}


async function navigate(
  page: Page,
  name: string
) {

  await page.getByRole("button", {
    name,
    exact: true,
  }).click();

  await expect(
    page.getByRole("heading", {
      name,
      exact: true,
    })
  ).toBeVisible();
}


test("loads all dashboard pages and historical data",
  async ({ page }, testInfo) => {

    const errors: string[] = [];

    page.on("pageerror", error => {
      errors.push(error.message);
    });

    await openDashboard(page);

    await expect(
      page.locator("#product-select option")
    ).toHaveCount(20);

    await expect(
      page.locator(".metric-card")
        .filter({ hasText: "Seven-day sales forecast" })
        .getByText("1,067.75", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText("£0.29", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByRole("heading", {
        name: "Historical sales activity",
      })
    ).toBeVisible();

    await expect(
      page.locator(".recharts-surface").first()
    ).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath("overview.png"),
      fullPage: true,
    });

    for (const name of [

      "Forecast",
      "Digital Twin",
      "Risk Analysis",
      "Optimizer",
      "Decision Insights",

    ]) {

      await navigate(page, name);
    }

    expect(errors).toEqual([]);
  }
);


test("updates deterministic and probabilistic outcomes",
  async ({ page }, testInfo) => {

    await openDashboard(page);

    await navigate(page, "Digital Twin");

    await expect(
      page.getByText("£28.11", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText("-£29.87", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText("50.86%", {
        exact: true,
      })
    ).toBeVisible();

    await page.getByLabel("Selling price (£)", {
      exact: true,
    }).fill("0.32");

    await expect(
      page.getByText("£40.15", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText("-£14.19", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText("49.92%", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText("34.63%", {
        exact: true,
      })
    ).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath("digital-twin.png"),
      fullPage: true,
    });

    await navigate(page, "Risk Analysis");

    await expect(
      page.getByRole("heading", {
        name: "Simulated profit distribution",
      })
    ).toBeVisible();

    await expect(
      page.getByText("-£14.19", {
        exact: true,
      })
    ).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath("risk-analysis.png"),
      fullPage: true,
    });

    await navigate(page, "Digital Twin");

    await page.getByRole("button", {
      name: "Reset product assumptions",
    }).click();

    await expect(
      page.getByLabel("Selling price (£)", {
        exact: true,
      })
    ).toHaveValue("0.29");
  }
);


test("reproduces optimization and counterfactual benchmarks",
  async ({ page }, testInfo) => {

    await openDashboard(page);

    await navigate(page, "Optimizer");

    await page.getByRole("button", {
      name: "Run optimization",
      exact: true,
    }).click();

    await expect(
      page.getByRole("heading", {
        name: "No feasible strategy",
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText(
        "0 of 308 candidate strategies satisfy all constraints."
      )
    ).toBeVisible();

    await expect(
      page.locator(".compact-stat")
        .filter({
          hasText: "Candidate selling price",
        })
    ).toContainText("£0.34");

    await expect(
      page.locator(".compact-stat")
        .filter({
          hasText: "Candidate reorder",
        })
    ).toContainText("300");

    await expect(
      page.locator(".compact-stat")
        .filter({
          hasText: "Risk-adjusted objective",
        })
    ).toContainText("-£49.31");

    await page.screenshot({
      path: testInfo.outputPath("optimizer.png"),
      fullPage: true,
    });

    await navigate(page, "Decision Insights");

    await expect(
      page.getByRole("heading", {
        name: "Diagnostic candidate — not a recommendation",
      })
    ).toBeVisible();

    await expect(
      page.getByRole("cell", {
        name: "Violated",
        exact: true,
      })
    ).toHaveCount(3);

    await page.getByRole("button", {
      name: "Run counterfactual analysis",
    }).click();

    await expect(
      page.getByText(
        "None of the tested cost levels restores feasibility.",
        { exact: false }
      )
    ).toBeVisible();

    await expect(
      page.getByRole("cell", {
        name: "£96.34",
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByRole("cell", {
        name: "78.79%",
        exact: true,
      })
    ).toHaveCount(5);

    await page.screenshot({
      path: testInfo.outputPath("decision-insights.png"),
      fullPage: true,
    });
  }
);


test("invalidates previous results when assumptions change",
  async ({ page }) => {

    await openDashboard(page);

    await navigate(page, "Optimizer");

    await page.getByRole("button", {
      name: "Run optimization",
      exact: true,
    }).click();

    await expect(
      page.getByRole("heading", {
        name: "No feasible strategy",
        exact: true,
      })
    ).toBeVisible();

    await navigate(page, "Digital Twin");

    await page.getByLabel("Selling price (£)", {
      exact: true,
    }).fill("0.32");

    await navigate(page, "Optimizer");

    await expect(
      page.getByRole("heading", {
        name: "No feasible strategy",
        exact: true,
      })
    ).toHaveCount(0);

    await navigate(page, "Digital Twin");

    await page.getByLabel("Selling price (£)", {
      exact: true,
    }).fill("0");

    await expect(
      page.getByRole("alert")
    ).toContainText("Prices must be positive.");

    await navigate(page, "Optimizer");

    await expect(
      page.getByRole("button", {
        name: "Run optimization",
        exact: true,
      })
    ).toBeDisabled();
  }
);


test("handles product switching and resets assumptions",
  async ({ page }) => {

    await openDashboard(page);

    await navigate(page, "Digital Twin");

    await page.getByLabel("Selling price (£)", {
      exact: true,
    }).fill("0.32");

    await page.getByLabel("Product", {
      exact: true,
    }).selectOption("22197");

    await expect(
      page.getByRole("heading", {
        name: "Business overview",
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.locator(".metric-card")
        .filter({ hasText: "Seven-day sales forecast" })
        .getByText("3,000.5", {
        exact: true,
      })
    ).toBeVisible();

    await page.getByLabel("Product", {
      exact: true,
    }).selectOption("84077");

    await navigate(page, "Digital Twin");

    await expect(
      page.getByLabel("Selling price (£)", {
        exact: true,
      })
    ).toHaveValue("0.29");
  }
);


test("finds feasible strategies under modified assumptions",
  async ({ page }) => {

    await openDashboard(page);

    await navigate(page, "Digital Twin");

    await page.getByLabel(
      "Fixed weekly expenses (£)",
      { exact: true }
    ).fill("0");

    await navigate(page, "Optimizer");

    await page.getByLabel(
      "Minimum fill rate (%)",
      { exact: true }
    ).fill("70");

    await page.getByLabel(
      "Maximum loss probability (%)",
      { exact: true }
    ).fill("100");

    await page.getByRole("button", {
      name: "Run optimization",
      exact: true,
    }).click();

    await expect(
      page.getByRole("heading", {
        name: "Feasible strategy identified",
        exact: true,
      })
    ).toBeVisible();

    await navigate(page, "Decision Insights");

    await expect(
      page.getByRole("heading", {
        name: "Selected feasible strategy",
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByRole("cell", {
        name: "Violated",
        exact: true,
      })
    ).toHaveCount(0);
  }
);


test("renders the workspace at mobile screen widths",
  async ({ page }, testInfo) => {

    await page.setViewportSize({
      width: 390,
      height: 844,
    });

    await openDashboard(page);

    await expect(
      page.locator(".metric-card")
        .filter({ hasText: "Seven-day sales forecast" })
        .getByText("1,067.75", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.locator(".recharts-surface").first()
    ).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath("mobile-overview.png"),
      fullPage: true,
    });

    await navigate(page, "Digital Twin");

    await expect(
      page.getByLabel("Selling price (£)", {
        exact: true,
      })
    ).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath("mobile-simulator.png"),
      fullPage: true,
    });

    const fitsViewport = await page.evaluate(() =>
      document.documentElement.scrollWidth
        <= window.innerWidth + 1
    );

    
if (!fitsViewport) {

  const overflow = await page.evaluate(() => ({

    viewportWidth: window.innerWidth,

    documentWidth: document.documentElement.scrollWidth,

    overflowingElements: Array.from(
      document.querySelectorAll("body *")
    )
      .map(element => {

        const rect = element.getBoundingClientRect();

        return {
          tag: element.tagName,
          className: element.getAttribute("class"),
          width: Math.round(rect.width),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          text: element.textContent?.trim().slice(0, 80)
        };

      })
      .filter(item => item.right > window.innerWidth + 1)
      .sort((a, b) => b.right - a.right)
      .slice(0, 15)

  }));

  console.log(
    "MOBILE OVERFLOW DIAGNOSTICS:",
    JSON.stringify(overflow, null, 2)
  );
}

expect(fitsViewport).toBe(true);

  }
);
