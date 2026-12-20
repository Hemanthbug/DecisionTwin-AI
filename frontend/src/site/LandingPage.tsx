import { useEffect, useState } from "react";

import {
  ArrowRight,
  ChartBellCurve,
  ChartNoAxesCombined,
  CircleCheck,
  Cloud,
  Lightbulb,
  PlayCircle,
  SlidersHorizontal,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

import {
  GITHUB_URL,
  GitHubIcon,
  LinkedInIcon,
  SiteLayout,
} from "./SiteChrome";
import { href } from "./router";
import { team } from "./team";
import { Avatar } from "./Avatar";

const features = [
  {
    icon: ChartNoAxesCombined,
    title: "Sales forecasting",
    body: "Six competing models, leakage-aware features and chronological splits produce seven-day forecasts with empirical prediction intervals.",
  },
  {
    icon: SlidersHorizontal,
    title: "Digital twin simulator",
    body: "Adjust price, unit cost, opening stock, reorder quantity and elasticity. Revenue, profit, inventory and cash flow update instantly.",
  },
  {
    icon: ChartBellCurve,
    title: "Monte Carlo risk",
    body: "10,000 bootstrap draws from historical forecast residuals reveal expected profit, loss probability, stockout risk and CVaR.",
  },
  {
    icon: Target,
    title: "Constrained optimizer",
    body: "Search hundreds of price and order combinations against budget, capacity, profit and service-level constraints.",
  },
  {
    icon: Lightbulb,
    title: "Explainable insights",
    body: "See exactly which constraints bind, by how much, and run counterfactuals instead of trusting a black-box answer.",
  },
  {
    icon: Cloud,
    title: "Serverless by design",
    body: "Simulation and search run in Web Workers inside your browser. The whole platform is served from AWS Amplify.",
  },
];

const steps = [
  {
    title: "Pick a product",
    body: "Start from ninety days of cleaned sales history for twenty retail products.",
  },
  {
    title: "Forecast demand",
    body: "Review the seven-day forecast, its interval, and how the model performed on held-out weeks.",
  },
  {
    title: "Stress-test the plan",
    body: "Model your price and order, then simulate 10,000 plausible outcomes to see the downside.",
  },
  {
    title: "Decide with evidence",
    body: "Let the optimizer search alternatives and explain the trade-offs before you commit.",
  },
];

const showcase = [
  {
    id: "overview",
    label: "Overview",
    image: "/images/overview.png",
    caption: "Historical sales, forecast and scenario health at a glance.",
  },
  {
    id: "twin",
    label: "Digital Twin",
    image: "/images/digital-twin.png",
    caption: "Change any business assumption and watch the outcome recompute.",
  },
  {
    id: "risk",
    label: "Risk Analysis",
    image: "/images/risk-analysis.png",
    caption: "Profit distributions, loss probability and tail risk from 10,000 draws.",
  },
  {
    id: "insights",
    label: "Decision Insights",
    image: "/images/decision-insights.png",
    caption: "Binding constraints and counterfactuals that explain every recommendation.",
  },
];

const stats = [
  { value: "10,000", label: "Simulated outcomes per scenario" },
  { value: "308", label: "Strategies evaluated by the optimizer" },
  { value: "6", label: "Forecasting methods benchmarked" },
  { value: "53", label: "Automated unit and end-to-end tests" },
];

export default function LandingPage({ section }: { section: string | null }) {
  const [activeShot, setActiveShot] = useState(showcase[0].id);
  const shot = showcase.find(item => item.id === activeShot) ?? showcase[0];

  useEffect(() => {
    if (!section) {
      window.scrollTo({ top: 0 });
      return;
    }
    document
      .getElementById(section)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [section]);

  return (
    <SiteLayout active="home">
      {/* Hero */}
      <section className="hero">
        <div className="hero-glow" aria-hidden="true" />
        <div className="site-container hero-grid">
          <div className="hero-copy">
            <span className="pill">
              <span className="pill-dot" />
              Live on AWS Amplify
            </span>

            <h1>
              Know the risk <span className="gradient-text">before</span> you
              place the order.
            </h1>

            <p className="hero-lead">
              DecisionTwin AI is a decision-intelligence workspace for retail
              pricing and inventory. It combines demand forecasting, a
              business digital twin, Monte Carlo risk analysis and
              constrained optimization, so every decision comes with its
              downside priced in.
            </p>

            <div className="hero-actions">
              <a className="site-button site-button-primary site-button-lg" href={href("signup")}>
                Create free account
                <ArrowRight size={18} />
              </a>
              <a className="site-button site-button-ghost site-button-lg" href={href("app")}>
                <PlayCircle size={18} />
                Explore the live demo
              </a>
            </div>

            <ul className="hero-checks">
              <li><CircleCheck size={16} /> No installation</li>
              <li><CircleCheck size={16} /> Runs in your browser</li>
              <li><CircleCheck size={16} /> Real retail data</li>
            </ul>
          </div>

          <div className="hero-visual">
            <div className="browser-frame">
              <div className="browser-bar">
                <span /><span /><span />
                <div className="browser-url">decisiontwin-ai.amplify.app</div>
              </div>
              <img
                src="/images/overview.png"
                alt="DecisionTwin AI dashboard showing historical sales, a seven-day forecast and scenario performance"
                width={1440}
                height={1307}
              />
            </div>

            <div className="float-card float-card-a">
              <span className="float-icon is-green"><TrendingUp size={16} /></span>
              <div>
                <small>Point forecast profit</small>
                <strong>+£28.11</strong>
              </div>
            </div>

            <div className="float-card float-card-b">
              <span className="float-icon is-red"><TrendingDown size={16} /></span>
              <div>
                <small>Expected after 10k simulations</small>
                <strong className="is-negative">−£29.87</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Problem / insight */}
      <section className="insight-band">
        <div className="site-container insight-grid">
          <div>
            <span className="eyebrow-label">Why it matters</span>
            <h2>A single forecast hides the downside.</h2>
          </div>
          <div className="insight-copy">
            <p>
              For our default product, the point forecast suggests a healthy
              operating profit. Simulate 10,000 realistic outcomes and the
              same plan has a <strong>50.86% chance of losing money</strong>.
              DecisionTwin AI surfaces that gap before capital is committed,
              then searches for a plan that survives it.
            </p>
            <div className="insight-metrics">
              <div>
                <strong>+£28.11</strong>
                <span>What the forecast says</span>
              </div>
              <div>
                <strong className="is-negative">−£29.87</strong>
                <span>Expected across 10k outcomes</span>
              </div>
              <div>
                <strong className="is-warning">50.86%</strong>
                <span>Probability of loss</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="section" id="features">
        <div className="site-container">
          <div className="section-heading">
            <span className="eyebrow-label">Platform</span>
            <h2>Everything between a forecast and a decision.</h2>
            <p>
              One workspace that carries your assumptions from historical
              data all the way to an explainable recommendation.
            </p>
          </div>

          <div className="feature-grid">
            {features.map(feature => {
              const Icon = feature.icon;
              return (
                <article className="feature-card" key={feature.title}>
                  <span className="feature-icon"><Icon size={22} /></span>
                  <h3>{feature.title}</h3>
                  <p>{feature.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="section section-muted" id="how-it-works">
        <div className="site-container">
          <div className="section-heading">
            <span className="eyebrow-label">How it works</span>
            <h2>From history to a defensible plan in four steps.</h2>
          </div>

          <ol className="steps">
            {steps.map((step, index) => (
              <li className="step" key={step.title}>
                <span className="step-number">{String(index + 1).padStart(2, "0")}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Showcase */}
      <section className="section" id="showcase">
        <div className="site-container">
          <div className="section-heading">
            <span className="eyebrow-label">Product tour</span>
            <h2>Built for analysts. Clear enough for executives.</h2>
          </div>

          <div className="showcase-tabs" role="tablist" aria-label="Product screens">
            {showcase.map(item => (
              <button
                key={item.id}
                role="tab"
                aria-selected={item.id === activeShot}
                className={item.id === activeShot ? "is-active" : ""}
                onClick={() => setActiveShot(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="showcase-frame" role="tabpanel">
            <div className="browser-bar">
              <span /><span /><span />
              <div className="browser-url">decisiontwin-ai.amplify.app · {shot.label}</div>
            </div>
            <div className="showcase-image">
              <img key={shot.id} src={shot.image} alt={`${shot.label} screen`} loading="lazy" />
            </div>
          </div>
          <p className="showcase-caption">{shot.caption}</p>
        </div>
      </section>

      {/* Stats */}
      <section className="stats-band">
        <div className="site-container stats-grid">
          {stats.map(stat => (
            <div key={stat.label}>
              <strong>{stat.value}</strong>
              <span>{stat.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Team teaser */}
      <section className="section">
        <div className="site-container team-teaser">
          <div className="section-heading is-left">
            <span className="eyebrow-label">The team</span>
            <h2>Built by people who care about better decisions.</h2>
            <p>
              DecisionTwin AI was created for the AWS Amplify “Your Ideas”
              hackathon by a two-person team combining product leadership
              and full-stack engineering.
            </p>
            <a className="text-link" href={href("about")}>
              Read our story <ArrowRight size={16} />
            </a>
          </div>

          <div className="team-mini-grid">
            {team.map(member => (
              <a
                key={member.name}
                className="team-mini"
                href={member.linkedin}
                target="_blank"
                rel="noreferrer"
              >
                <Avatar member={member} />
                <div>
                  <strong>{member.name}</strong>
                  <span>{member.role}</span>
                </div>
                <LinkedInIcon size={18} />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="cta-band">
        <div className="site-container cta-inner">
          <div>
            <h2>Stop guessing. Start simulating.</h2>
            <p>Create an account in seconds, or jump straight into the live demo.</p>
          </div>
          <div className="cta-actions">
            <a className="site-button site-button-light site-button-lg" href={href("signup")}>
              Get started free
              <ArrowRight size={18} />
            </a>
            <a className="site-button site-button-outline-light site-button-lg" href={GITHUB_URL} target="_blank" rel="noreferrer">
              <GitHubIcon size={18} />
              View source
            </a>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
