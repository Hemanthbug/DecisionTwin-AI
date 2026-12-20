import {
  test,
  expect,
  type Page,
} from "@playwright/test";


async function openDashboard(page: Page) {

  await page.goto("/#/app");

  // Signed-out visitors are sent to sign in; enter as a guest.
  await expect(page).toHaveURL(/#\/signin$/);
  await page.getByRole("button", {
    name: "Continue as guest",
    exact: true,
  }).click();

  await expect(
    page.getByRole("heading", {
      name: "Business overview",
      exact: true,
    })
  ).toBeVisible();

  await expect(
    page.getByRole("combobox", { name: "Product", exact: true })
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
        .filter({ hasText: /\d+-day sales forecast/ })
        .getByText("1,067.75", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText("$0.29", {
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
      page.getByText("$28.11", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText("-$29.87", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText("50.86%", {
        exact: true,
      })
    ).toBeVisible();

    await page.getByLabel("Selling price ($)", {
      exact: true,
    }).fill("0.32");

    await expect(
      page.getByText("$40.15", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByText("-$14.19", {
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
        name: "Weighted profit distribution",
      })
    ).toBeVisible();

    await expect(
      page.getByText("-$14.19", {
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
      page.getByLabel("Selling price ($)", {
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
    ).toContainText("$0.34");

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
    ).toContainText("-$49.31");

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
        name: "$96.34",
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

    await page.getByLabel("Selling price ($)", {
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

    await page.getByLabel("Selling price ($)", {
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

    await page.getByLabel("Selling price ($)", {
      exact: true,
    }).fill("0.32");

    await page.locator("#product-select").selectOption("22197");

    await expect(
      page.getByRole("heading", {
        name: "Business overview",
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.locator(".metric-card")
        .filter({ hasText: /\d+-day sales forecast/ })
        .getByText("3,000.5", {
        exact: true,
      })
    ).toBeVisible();

    await page.locator("#product-select").selectOption("84077");

    await navigate(page, "Digital Twin");

    await expect(
      page.getByLabel("Selling price ($)", {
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
      "Fixed weekly expenses ($)",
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

    expect(await page.locator("#product-select").evaluate(el=>el.clientWidth)).toBeGreaterThan(200);
    await expect(
      page.locator(".metric-card")
        .filter({ hasText: /\d+-day sales forecast/ })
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
      page.getByLabel("Selling price ($)", {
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


test("links filters, moving averages, scenario updates and stock shares",async({page})=>{
  await openDashboard(page);
  const history=page.getByLabel("Historical date range");
  await history.selectOption("30");
  await expect(page.getByRole("img",{name:/Daily recorded units sold chart across 30/})).toBeVisible();
  await page.getByRole("button",{name:"Weekly"}).click();
  await page.getByLabel("Sales metric").selectOption("revenue");
  await expect(page.locator(".recharts-line-curve")).toBeVisible();
  await page.getByLabel("Moving average").uncheck();
  await expect(page.locator(".recharts-line-curve")).toHaveCount(0);
  await navigate(page,"Forecast");
  await expect(page.getByRole("heading",{name:/aggregate forecast/})).toBeVisible();
  await page.getByRole("button",{name:"Overview"}).click();
  await expect(history).toHaveValue("30");
  await page.locator("#product-select").selectOption("22197");
  await expect(history).toHaveValue("30");
  await expect(page.getByRole("img",{name:/Weekly recorded units/})).toBeVisible();
  const price=page.getByLabel("Selling price ($)",{exact:true});
  await price.fill("0.31");
  await price.fill("0.34");
  await expect(page.locator(".scenario-strip")).toContainText(/Expected profit .*\$/);
  await navigate(page,"Digital Twin");
  await expect(price).toHaveValue("0.34");
  await page.getByLabel("Donut metric").selectOption("1");
  await expect(page.getByRole("img",{name:/Demand fulfillment/})).toBeVisible();
  await page.getByLabel("Opening inventory",{exact:true}).fill("0");
  await page.getByLabel("Reorder quantity",{exact:true}).fill("0");
  await page.getByLabel("Donut metric").selectOption("0");
  await expect(page.getByText("No available inventory.")).toBeVisible();
});

test("keeps chart layouts within desktop, tablet, and mobile viewports",
  async ({ page }) => {
    await openDashboard(page);

    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= window.innerWidth + 1
      )).toBe(true);
      await expect(
        page.getByRole("img", {
          name: /Daily recorded units sold chart/,
        })
      ).toBeVisible();
    }
  }
);

test("controls histogram, target, export and fullscreen",async({page})=>{
  await openDashboard(page);
  await navigate(page,"Risk Analysis");
  await page.getByLabel("Histogram bins").selectOption("6");
  await expect(page.getByRole("img",{name:/across 6 bins/})).toBeVisible();
  await page.getByLabel("Profit target ($)").fill("47");
  await expect(page.getByText(/Probability of profit ≤ \$47/)).toBeVisible();
  await page.getByLabel("Cumulative probability").uncheck();
  await expect(page.getByText("Empirical CDF")).toHaveCount(0);
  await page.getByRole("button",{name:"Fullscreen"}).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Exit fullscreen"})).toHaveCount(0);
  const download=page.waitForEvent("download");
  await page.getByText("Export JSON").click();
  expect((await download).suggestedFilename()).toMatch(/json$/);
  await page.getByText("Restore defaults").click();
  await expect(page.getByLabel("Cumulative probability")).toBeChecked();
});

test("previews, applies and invalidates sensitivity results",async({page},info)=>{
  await openDashboard(page);
  await navigate(page,"Optimizer");
  await page.getByLabel("Horizontal variable").selectOption("unit_cost");
  await page.getByLabel("Horizontal variable").selectOption("selling_price");
  await page.getByLabel("Series variable").selectOption("fixed_cost");
  await page.getByLabel("Outcome metric").selectOption("expected_revenue");
  const picker=page.getByRole("group",{name:"Visible series"});
  const series=picker.getByRole("checkbox",{checked:true});
  await expect(series).toHaveCount(3);
  await expect(picker.getByRole("checkbox",{name:/current/})).toBeChecked();
  const lines=page.locator(".series-canvas .recharts-line-curve");
  await expect(lines).toHaveCount(3);
  await series.first().uncheck();
  await expect(lines).toHaveCount(2);
  const cell=page.locator(".series-canvas g[role=button]").last();
  await cell.hover();
  await expect(page.getByRole("tooltip")).toContainText("Fixed expenses");
  await expect(page.getByRole("tooltip")).toContainText("Expected revenue");
  await cell.click();
  await expect(page.locator(".preview")).toContainText("Expected revenue");
  await navigate(page,"Digital Twin");
  const price=page.getByLabel("Selling price ($)",{exact:true});
  await expect(price).toHaveValue("0.29");
  await navigate(page,"Optimizer");
  await page.getByRole("button",{name:"Run optimization",exact:true}).click();
  await expect(page.getByRole("heading",{name:"No feasible strategy"})).toBeVisible();
  await cell.click();
  await page.screenshot({path:info.outputPath("multi-series.png")});
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.locator(".series-plot").screenshot({path:info.outputPath("mobile-series.png")});
  await page.getByText("Apply scenario").click();
  await expect(page.getByRole("heading",{name:"No feasible strategy"})).toHaveCount(0);
  await expect(page.locator(".preview")).toHaveCount(0);
  await page.getByRole("combobox",{name:"View",exact:true}).selectOption("curve");
  await expect(page.getByText(/Original baseline/)).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator(".recharts-line-curve")).toBeVisible();
  await page.screenshot({path:info.outputPath("mobile-curve.png")});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await navigate(page,"Digital Twin");
  await expect(price).not.toHaveValue("0.29");
});

test("ignores an obsolete sensitivity worker reply after the next view loads", async ({page}) => {
  await page.addInitScript(() => {
    let intercepted = false;
    const Original = window.Worker;
    window.Worker = class extends Original {
      override postMessage(...args: Parameters<Worker["postMessage"]>) {
        const request = args[0];
        if (!intercepted && request?.x && request?.y) {
          intercepted = true;
          const deliver = this.onmessage!;
          this.onmessage = event => {
            document.documentElement.dataset.held = "true";
            window.addEventListener("release-response", () => deliver.call(this,event), {once:true});
          };
        }
        super.postMessage(...args);
      }
    };
  });
  await openDashboard(page);
  await navigate(page,"Optimizer");
  await expect(page.locator("html")).toHaveAttribute("data-held","true");
  await page.getByRole("combobox",{name:"View",exact:true}).selectOption("curve");
  await expect(page.getByText(/Original baseline/)).toBeVisible();
  await page.evaluate(async () => {
    window.dispatchEvent(new Event("release-response"));
    await new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  await expect(page.getByText(/Original baseline/)).toBeVisible();
  await expect(page.locator(".recharts-line-curve")).toBeVisible();
});
