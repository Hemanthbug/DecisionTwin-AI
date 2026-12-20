import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CircleCheck,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Quote,
  UserRound,
} from "lucide-react";

import { BrandMark } from "./SiteChrome";
import { href, navigate } from "./router";
import {
  AuthError,
  continueAsGuest,
  isValidEmail,
  passwordStrength,
  signIn,
  signUp,
} from "./auth";

type Mode = "signin" | "signup";

type FieldErrors = Partial<Record<"name" | "email" | "password" | "terms", string>>;

export default function AuthPage({ mode }: { mode: Mode }) {
  const isSignUp = mode === "signup";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [terms, setTerms] = useState(false);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const strength = useMemo(() => passwordStrength(password), [password]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setErrors({});
    setFormError(null);
    setNotice(null);
    setPassword("");
    document.title = isSignUp
      ? "Create account | DecisionTwin AI"
      : "Sign in | DecisionTwin AI";
  }, [isSignUp]);

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (isSignUp && name.trim().length < 2) next.name = "Enter your full name.";
    if (!isValidEmail(email)) next.email = "Enter a valid email address.";
    if (isSignUp && password.length < 8) next.password = "Use at least 8 characters.";
    if (!isSignUp && !password) next.password = "Enter your password.";
    if (isSignUp && !terms) next.terms = "Please accept the terms to continue.";
    return next;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      if (isSignUp) {
        await signUp({ name, email, organization, password });
      } else {
        await signIn({ email, password, remember });
      }
      navigate("app");
    } catch (error) {
      if (error instanceof AuthError && error.field) {
        setErrors({ [error.field]: error.message });
      } else {
        setFormError(
          error instanceof Error ? error.message : "Something went wrong. Try again."
        );
      }
    } finally {
      setBusy(false);
    }
  }

  function handleGuest() {
    continueAsGuest();
    navigate("app");
  }

  return (
    <div className="auth">
      <div className="auth-form-side">
        <div className="auth-topbar">
          <BrandMark />
          <a className="auth-back" href={href("home")}>
            <ArrowLeft size={16} />
            Back to site
          </a>
        </div>

        <div className="auth-form-wrap">
          <div className="auth-heading">
            <h1>{isSignUp ? "Create your account" : "Welcome back"}</h1>
            <p>
              {isSignUp
                ? "Start making risk-aware pricing and inventory decisions."
                : "Sign in to continue to your DecisionTwin workspace."}
            </p>
          </div>

          {formError && (
            <div className="auth-alert is-error" role="alert">{formError}</div>
          )}
          {notice && (
            <div className="auth-alert is-info" role="status">{notice}</div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {isSignUp && (
              <Field
                id="name"
                label="Full name"
                error={errors.name}
                icon={<UserRound size={18} />}
              >
                <input
                  id="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Jane Doe"
                  value={name}
                  onChange={event => setName(event.target.value)}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "name-error" : undefined}
                />
              </Field>
            )}

            <Field
              id="email"
              label={isSignUp ? "Work email" : "Email"}
              error={errors.email}
              icon={<Mail size={18} />}
            >
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={event => setEmail(event.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "email-error" : undefined}
              />
            </Field>

            {isSignUp && (
              <Field
                id="organization"
                label="Company"
                optional
                icon={<Building2 size={18} />}
              >
                <input
                  id="organization"
                  type="text"
                  autoComplete="organization"
                  placeholder="Acme Retail"
                  value={organization}
                  onChange={event => setOrganization(event.target.value)}
                />
              </Field>
            )}

            <Field
              id="password"
              label="Password"
              error={errors.password}
              icon={<LockKeyhole size={18} />}
              action={
                !isSignUp && (
                  <button
                    type="button"
                    className="auth-link-button"
                    onClick={() =>
                      setNotice(
                        "Password reset by email is coming soon. For now, create a new account or continue as a guest."
                      )
                    }
                  >
                    Forgot password?
                  </button>
                )
              }
            >
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete={isSignUp ? "new-password" : "current-password"}
                placeholder={isSignUp ? "At least 8 characters" : "Enter your password"}
                value={password}
                onChange={event => setPassword(event.target.value)}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "password-error" : undefined}
              />
              <button
                type="button"
                className="auth-eye"
                onClick={() => setShowPassword(value => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </Field>

            {isSignUp && password && (
              <div className="strength" aria-live="polite">
                <div className="strength-bars">
                  {[1, 2, 3, 4].map(level => (
                    <span
                      key={level}
                      className={level <= strength.level ? `is-on level-${strength.level}` : ""}
                    />
                  ))}
                </div>
                <span>Password strength: {strength.label}</span>
              </div>
            )}

            {isSignUp ? (
              <div>
                <label className="auth-check">
                  <input
                    type="checkbox"
                    checked={terms}
                    onChange={event => setTerms(event.target.checked)}
                  />
                  <span>
                    I agree to the Terms of Service and Privacy Policy.
                  </span>
                </label>
                {errors.terms && <p className="field-error">{errors.terms}</p>}
              </div>
            ) : (
              <label className="auth-check">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={event => setRemember(event.target.checked)}
                />
                <span>Keep me signed in</span>
              </label>
            )}

            <button className="auth-submit" type="submit" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle size={18} className="spin" />
                  {isSignUp ? "Creating account…" : "Signing in…"}
                </>
              ) : (
                <>
                  {isSignUp ? "Create account" : "Sign in"}
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="auth-divider"><span>or</span></div>

          <button className="auth-guest" type="button" onClick={handleGuest}>
            Continue as guest
          </button>

          <p className="auth-switch">
            {isSignUp ? "Already have an account?" : "New to DecisionTwin AI?"}{" "}
            <a href={href(isSignUp ? "signin" : "signup")}>
              {isSignUp ? "Sign in" : "Create an account"}
            </a>
          </p>

          <p className="auth-fineprint">
            Accounts are stored securely in this browser while DecisionTwin AI
            runs as a static demo. Passwords are salted and hashed, never saved
            in plain text.
          </p>
        </div>
      </div>

      <aside className="auth-brand-side" aria-hidden="true">
        <div className="hero-glow" />
        <div className="auth-brand-content">
          <span className="pill">
            <span className="pill-dot" />
            Decision intelligence for retail
          </span>

          <h2>
            Forecast. Simulate.
            <br />
            <span className="gradient-text">Decide with confidence.</span>
          </h2>

          <ul className="auth-benefits">
            <li><CircleCheck size={18} /> Seven-day forecasts with prediction intervals</li>
            <li><CircleCheck size={18} /> 10,000 Monte Carlo outcomes for every plan</li>
            <li><CircleCheck size={18} /> Constrained optimization you can explain</li>
          </ul>

          <div className="auth-preview">
            <img src="/images/risk-analysis.png" alt="" />
          </div>

          <figure className="auth-quote">
            <Quote size={20} />
            <blockquote>
              A point forecast said this order would make money. The
              simulation showed a coin-flip chance of losing it.
            </blockquote>
            <figcaption>From the DecisionTwin AI benchmark product</figcaption>
          </figure>
        </div>
      </aside>
    </div>
  );
}

function Field({
  id,
  label,
  error,
  icon,
  optional,
  action,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  icon: ReactNode;
  optional?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      <div className="field-label-row">
        <label htmlFor={id}>
          {label}
          {optional && <span className="field-optional">Optional</span>}
        </label>
        {action}
      </div>
      <div className="field-control">
        <span className="field-icon">{icon}</span>
        {children}
      </div>
      {error && (
        <p className="field-error" id={`${id}-error`}>{error}</p>
      )}
    </div>
  );
}
