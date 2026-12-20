# DecisionTwin AI: price the downside before you place the order

*Built for the AWS Amplify Your Ideas hackathon by Chandu Siripi (project lead) and Hemanth Kondakinda (developer).*

**Live app:** https://decisiontwin-ai.amplify.app · **Code:** https://github.com/Hemanthbug/DecisionTwin-AI

## What we built

DecisionTwin AI is a decision workspace for small retailers. Think of the owner of a small online gift shop. Every week they decide two things for each product: what price to charge, and how many units to reorder. Most do it with a spreadsheet and a gut feeling. One number comes out, "we should make about $28 this week", and they place the order.

DecisionTwin AI puts four tools in one browser app:

1. **Demand forecasting.** It tests several simple models on held-out weeks of real sales history and keeps the one with the lowest error.
2. **A business digital twin.** You enter price, unit cost, opening stock, reorder quantity, fixed costs and holding cost, and it calculates revenue, profit, leftover stock and missed sales.
3. **Monte Carlo risk analysis.** It runs 10,000 simulated weeks built from the forecast's real past errors, so you see the full range of outcomes, not just one.
4. **A constrained optimizer.** It searches price and reorder combinations that respect your budget, warehouse capacity, maximum loss probability and minimum fill rate. When no combination meets every rule, it says so honestly.

You can try it on the built-in UCI Online Retail II dataset, or upload your own sales CSV in **Data Studio**. The whole analysis runs inside your browser in a Web Worker, so your data never leaves your machine. The dashboard switches to your dataset automatically, and every chart and number updates to match.

## Why it matters

Small retailers don't go broke on their average week. They go broke on the bad weeks they never planned for: a reorder that sits unsold, or a price cut that eats the margin. Big chains have analysts and planning software to price that risk. A small shop has a spreadsheet. We wanted to give that owner the same view a big chain gets: "this plan makes money on average" and also "here is how likely it is to lose money, and how bad the worst weeks look."

## Our "aha" moment

The moment that shaped the product came from our own sample product. For one item, the plain spreadsheet-style calculation said the plan would make a **$28.11 operating profit**. When we ran the same plan through 10,000 simulated weeks, the **expected result was a loss of $29.87, with a 50.86% chance of losing money**.

Same product, same price, same order. The single-number forecast hid the fact that sales vary a lot from week to week, and that unsold stock costs real money. That gap became our headline: *know the risk before you place the order.*

## A tip that helped us

The **aws-amplify skill in the AWS Agent Toolkit** was a big help. We built and shipped with an AI coding agent that had the skill installed. It used the Gen 3 workflow (`amplify.jsonc` plus `aws amplifygen3`), deployed every change to a preview environment first, and only went to production when we approved.

One lesson worth sharing: our app lives in a `frontend/` folder inside a larger repository that also holds the Python analysis. Once we connected GitHub with `frontend` as the root directory, a CLI deploy run from inside `frontend/` failed with `OUTPUT_DIRECTORY_NOT_FOUND`. The fix was to deploy the whole repository and let Amplify step into the root directory itself. If you have a monorepo, set the root directory, then deploy from the repo root.

## What we learned, and what we'd do differently

- **Port carefully, then prove it.** The forecasting and simulation logic started in Python. We rebuilt it in TypeScript so uploads could run in the browser, then checked it against the full UCI file of over a million rows. Forecasts and reference prices matched the Python results exactly. That check gave us confidence to ship uploads.
- **Honest outputs build trust.** When no price and reorder combination meets every rule, the optimizer says so and labels its closest candidate "diagnostic only", not a recommendation. A tool that says "nothing meets your rules" is more useful than one that quietly picks a plan anyway.
- **Next time,** we would use Amazon Cognito for accounts from day one instead of browser-only sign-in. We would also store uploaded datasets in the cloud so a user can open them on any device.

## What it costs to run

DecisionTwin AI runs on the **AWS Amplify Basic plan: $0 per month, with overages turned off**. The plan includes 100 GB of data transfer and 1,000,000 requests. The app is a static React site. All forecasting, simulation and optimization runs in the visitor's browser, so there is no server, database or AI inference endpoint to pay for. At hackathon traffic, our hosting bill is **$0**. If traffic grew past the free allowances, we would check Amplify pricing before turning on any paid features.

## Try it

Open https://decisiontwin-ai.amplify.app, choose **Explore the live demo** to look around as a guest, or create an account and upload your own sales file in Data Studio. We'd love to hear what you think.

*#commercial-potential*
