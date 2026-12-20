# Demo video script (2 min 13 s)

Made for the **AWS Amplify Your Ideas** competition. A ready-made recording with a
synthetic voiceover (macOS "Samantha") was produced from this script against the
live site. To record your own voice instead, read the narration over the same
screens. Your own voice usually tells the story better than a synthetic one.

| # | Time | Screen | Narration |
|---|---|---|---|
| 1 | 0:00 | Landing page hero | This is DecisionTwin AI, built by Chandu Siripi and Hemanth Kondakinda for the AWS Amplify Your Ideas competition. It helps small retailers decide what price to charge and how much stock to reorder, and shows the risk before they place the order. |
| 2 | 0:15 | Scroll through the landing features | Picture the owner of a small online gift shop. Every week they choose a price and a reorder quantity with a spreadsheet and one best guess. DecisionTwin combines demand forecasting, a business digital twin, Monte Carlo risk analysis and constrained optimization in one browser app. |
| 3 | 0:31 | Sign in → Continue as guest → Overview | Let's open the live demo as a guest. The overview uses real sales history from the UCI Online Retail dataset. The forecasting model was chosen by testing it on held-out weeks, and the seven day forecast comes with a prediction interval. |
| 4 | 0:45 | Digital Twin | In the Digital Twin, we set the price, unit cost, stock and fixed expenses. The simple point forecast says this plan earns $28.11 of operating profit. |
| 5 | 0:56 | Risk Analysis | But Risk Analysis runs ten thousand simulated weeks, built from the forecast's real past errors. The same plan has an expected loss of $29.87, and a 51% chance of losing money. That gap is exactly why we built DecisionTwin. |
| 6 | 1:12 | Optimizer → Run optimization | The Optimizer searches price and reorder combinations against a budget, warehouse capacity, a maximum loss risk and a minimum fill rate. Here, no plan meets every rule, and the app says so honestly instead of pretending. |
| 7 | 1:26 | Decision Insights | Decision Insights explains the closest candidate constraint by constraint, and tests how lower fixed costs would change the outcome. |
| 8 | 1:34 | Data Studio → Try with sample data → Continue → Run analysis | Retailers can also bring their own data. In Data Studio, they upload a sales file, confirm the detected columns, and run the analysis. Everything runs in a Web Worker inside the browser, so the data never leaves their device. |
| 9 | 1:47 | Results charts → Open in dashboard | The results show forecasts, default versus optimized profit, and loss risk for every product. One click opens them in the dashboard, which switches to the new dataset automatically. |
| 10 | 1:58 | Back to the landing page | DecisionTwin AI is hosted on AWS Amplify Gen 3. It was deployed with the Amplify skill from the AWS Agent Toolkit, on the free Basic plan, for zero dollars a month. Try it at decisiontwin-ai.amplify.app. |

## How the recording was made

1. Narration clips: `say -v Samantha -r 182 -o sN.aiff "<line>"`.
2. Screen capture: a Playwright script drives https://decisiontwin-ai.amplify.app
   at 1280×720 with video recording on. It holds each scene for the length of its
   narration clip.
3. Mixing: ffmpeg places each clip at its scene's start time and encodes H.264
   and AAC to MP4.
