import { useEffect, useState, type ReactNode } from "react";

import {
  ArrowRight,
  BrainCircuit,
  LayoutDashboard,
  Menu,
  X,
} from "lucide-react";

import { href, navigate, type Route } from "./router";
import { signOut, useSession } from "./auth";

export const LIVE_URL = "https://decisiontwin-ai.amplify.app";
export const GITHUB_URL = "https://github.com/Hemanthbug/DecisionTwin-AI";

export function LinkedInIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
    </svg>
  );
}

export function GitHubIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 .3a12 12 0 0 0-3.8 23.38c.6.12.83-.26.83-.57L9 21.07c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.14-.3-.54-1.52.1-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.64 1.66.24 2.88.12 3.18a4.65 4.65 0 0 1 1.23 3.22c0 4.61-2.8 5.63-5.48 5.92.42.36.81 1.1.81 2.22l-.01 3.29c0 .31.2.69.82.57A12 12 0 0 0 12 .3Z" />
    </svg>
  );
}

export function BrandMark({ to = "home" }: { to?: Route }) {
  return (
    <a className="site-brand" href={href(to)} aria-label="DecisionTwin AI home">
      <span className="site-brand-icon">
        <BrainCircuit size={20} />
      </span>
      <span className="site-brand-name">
        DecisionTwin <em>AI</em>
      </span>
    </a>
  );
}

const links: { label: string; route: Route; section?: string }[] = [
  { label: "Product", route: "home", section: "features" },
  { label: "How it works", route: "home", section: "how-it-works" },
  { label: "Showcase", route: "home", section: "showcase" },
  { label: "About", route: "about" },
];

export function SiteHeader({ active }: { active?: Route }) {
  const user = useSession();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener("hashchange", close);
    return () => window.removeEventListener("hashchange", close);
  }, []);

  return (
    <header className={`site-header ${scrolled || open ? "is-solid" : ""}`}>
      <div className="site-container site-header-inner">
        <BrandMark />

        <nav
          className={`site-nav ${open ? "is-open" : ""}`}
          aria-label="Main"
        >
          {links.map(link => (
            <a
              key={link.label}
              href={href(link.route, link.section)}
              className={
                active === link.route && !link.section ? "is-active" : ""
              }
              aria-current={
                active === link.route && !link.section ? "page" : undefined
              }
            >
              {link.label}
            </a>
          ))}

          <div className="site-nav-actions">
            {user && !user.guest ? (
              <>
                <button
                  type="button"
                  className="site-nav-signin"
                  onClick={() => {
                    signOut();
                    navigate("home");
                  }}
                  title={user.email}
                >
                  Sign out
                </button>
                <a className="site-button site-button-primary" href={href("app")}>
                  <LayoutDashboard size={16} />
                  Open dashboard
                </a>
              </>
            ) : user?.guest ? (
              <>
                <a className="site-nav-signin" href={href("signin")}>
                  Sign in
                </a>
                <a className="site-button site-button-primary" href={href("app")}>
                  <LayoutDashboard size={16} />
                  Open dashboard
                </a>
              </>
            ) : (
              <>
                <a className="site-nav-signin" href={href("signin")}>
                  Sign in
                </a>
                <a className="site-button site-button-primary" href={href("signup")}>
                  Get started
                  <ArrowRight size={16} />
                </a>
              </>
            )}
          </div>
        </nav>

        <button
          className="site-menu-toggle"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen(value => !value)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="site-container site-footer-grid">
        <div className="site-footer-brand">
          <BrandMark />
          <p>
            Risk-aware pricing and inventory decisions for retail teams.
            Forecast, simulate and optimize before you commit capital.
          </p>
          <div className="site-footer-social">
            <a href={GITHUB_URL} target="_blank" rel="noreferrer" aria-label="GitHub repository">
              <GitHubIcon size={18} />
            </a>
            <a
              href="https://www.linkedin.com/in/siripi-chandu/"
              target="_blank"
              rel="noreferrer"
              aria-label="Chandu Siripi on LinkedIn"
            >
              <LinkedInIcon size={18} />
            </a>
          </div>
        </div>

        <div>
          <h3>Product</h3>
          <a href={href("home", "features")}>Features</a>
          <a href={href("home", "how-it-works")}>How it works</a>
          <a href={href("home", "showcase")}>Showcase</a>
          <a href={href("app")}>Dashboard</a>
        </div>

        <div>
          <h3>Company</h3>
          <a href={href("about")}>About us</a>
          <a href={href("about")}>Our team</a>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer">Source code</a>
        </div>

        <div>
          <h3>Account</h3>
          <a href={href("signin")}>Sign in</a>
          <a href={href("signup")}>Create account</a>
          <a href={LIVE_URL} target="_blank" rel="noreferrer">Live app</a>
        </div>
      </div>

      <div className="site-container site-footer-bottom">
        <span>© {year} DecisionTwin AI. Built on AWS Amplify.</span>
        <span>
          Demo data: UCI Online Retail II (CC BY 4.0). Results are
          historical and illustrative.
        </span>
      </div>
    </footer>
  );
}

export function SiteLayout({
  active,
  children,
}: {
  active?: Route;
  children: ReactNode;
}) {
  return (
    <div className="site">
      <a
        className="skip-link"
        href="#main"
        onClick={event => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      <SiteHeader active={active} />
      <main id="main" tabIndex={-1}>{children}</main>
      <SiteFooter />
    </div>
  );
}
