import { useEffect } from "react";

import {
  ArrowRight,
  Compass,
  ExternalLink,
  Eye,
  Gauge,
  ShieldCheck,
} from "lucide-react";

import {
  GITHUB_URL,
  GitHubIcon,
  LIVE_URL,
  LinkedInIcon,
  SiteLayout,
} from "./SiteChrome";
import { href } from "./router";
import { team } from "./team";

const values = [
  {
    icon: Eye,
    title: "Transparency over magic",
    body: "Every recommendation shows its assumptions, constraints and the evidence behind it.",
  },
  {
    icon: ShieldCheck,
    title: "Honest uncertainty",
    body: "We report intervals, loss probabilities and tail risk, not just a single optimistic number.",
  },
  {
    icon: Gauge,
    title: "Fast, local, private",
    body: "Simulations run in your browser, so exploring a scenario takes seconds and stays on your device.",
  },
  {
    icon: Compass,
    title: "Built for decisions",
    body: "Analytics exist to change what you do next. Each screen ends in an action you can take.",
  },
];

const stack = [
  { group: "Data & ML", items: ["Python", "Pandas", "NumPy", "DuckDB", "scikit-learn"] },
  { group: "Application", items: ["React", "TypeScript", "Vite", "Recharts", "Web Workers"] },
  { group: "Cloud & quality", items: ["AWS Amplify Gen 3", "Vitest", "Playwright"] },
];

export default function AboutPage() {
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  return (
    <SiteLayout active="about">
      <section className="page-hero">
        <div className="hero-glow" aria-hidden="true" />
        <div className="site-container page-hero-inner">
          <span className="pill">
            <span className="pill-dot" />
            About us
          </span>
          <h1>
            Helping retailers make decisions they can{" "}
            <span className="gradient-text">defend</span>.
          </h1>
          <p className="hero-lead">
            DecisionTwin AI turns historical sales into a living model of the
            business, so teams can test prices and orders against thousands
            of possible futures before spending a single dollar.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="site-container story-grid">
          <div>
            <span className="eyebrow-label">Our story</span>
            <h2>Why we built DecisionTwin AI</h2>
          </div>
          <div className="story-copy">
            <p>
              Retail teams set prices and reorder quantities every week, usually
              from a single forecast. When sales land above or below that number,
              the result is lost revenue, empty shelves or cash tied up in excess
              stock.
            </p>
            <p>
              We wanted a tool that treats uncertainty as a first-class input.
              DecisionTwin AI forecasts demand with benchmarked models, mirrors
              the business in an interactive digital twin, simulates 10,000
              outcomes for each plan and searches for strategies that satisfy
              real budget, capacity and service-level constraints. When no plan
              fits, it says so and explains why.
            </p>
            <p>
              The project began as our submission to the AWS Amplify “Your
              Ideas” hackathon and is live today at{" "}
              <a href={LIVE_URL} target="_blank" rel="noreferrer">
                decisiontwin-ai.amplify.app
              </a>
              .
            </p>
          </div>
        </div>
      </section>

      <section className="section section-muted" id="team">
        <div className="site-container">
          <div className="section-heading">
            <span className="eyebrow-label">The team</span>
            <h2>Meet the people behind the platform.</h2>
          </div>

          <div className="team-grid">
            {team.map(member => (
              <article className="team-card" key={member.name}>
                <div className="team-photo">
                  <img
                    src={member.photo}
                    alt={`Portrait of ${member.name}`}
                    style={{ objectPosition: member.photoPosition }}
                    loading="lazy"
                  />
                </div>
                <div className="team-card-top">
                  <div>
                    <h3>{member.name}</h3>
                    <span className="team-role">{member.role}</span>
                  </div>
                </div>
                <p>{member.bio}</p>
                <ul className="tag-list">
                  {member.focus.map(item => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <a
                  className="linkedin-button"
                  href={member.linkedin}
                  target="_blank"
                  rel="noreferrer"
                >
                  <LinkedInIcon size={16} />
                  Connect on LinkedIn
                </a>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="site-container">
          <div className="section-heading">
            <span className="eyebrow-label">What we believe</span>
            <h2>Principles that shape the product.</h2>
          </div>
          <div className="feature-grid feature-grid-4">
            {values.map(value => {
              const Icon = value.icon;
              return (
                <article className="feature-card" key={value.title}>
                  <span className="feature-icon"><Icon size={22} /></span>
                  <h3>{value.title}</h3>
                  <p>{value.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section section-muted">
        <div className="site-container">
          <div className="section-heading">
            <span className="eyebrow-label">Technology</span>
            <h2>Built on a modern, serverless stack.</h2>
          </div>
          <div className="stack-grid">
            {stack.map(column => (
              <div className="stack-card" key={column.group}>
                <h3>{column.group}</h3>
                <ul className="tag-list">
                  {column.items.map(item => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="cta-band">
        <div className="site-container cta-inner">
          <div>
            <h2>See it for yourself.</h2>
            <p>The full platform is live. Create an account or open the demo.</p>
          </div>
          <div className="cta-actions">
            <a className="site-button site-button-light site-button-lg" href={href("signup")}>
              Create account
              <ArrowRight size={18} />
            </a>
            <a className="site-button site-button-outline-light site-button-lg" href={LIVE_URL} target="_blank" rel="noreferrer">
              <ExternalLink size={18} />
              Visit live app
            </a>
            <a className="site-button site-button-outline-light site-button-lg" href={GITHUB_URL} target="_blank" rel="noreferrer">
              <GitHubIcon size={18} />
              GitHub
            </a>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
