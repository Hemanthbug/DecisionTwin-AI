import { useEffect, useState } from "react";

/*
 * Browser-local account service.
 *
 * DecisionTwin AI is a static deployment with no backend, so accounts
 * are kept in this browser only. Passwords are never stored in plain
 * text: each one is salted and hashed with SHA-256 via Web Crypto.
 *
 * The public functions (signUp, signIn, signOut, useSession) are the
 * seam for a hosted identity provider such as Amazon Cognito: swap the
 * implementations and the pages keep working unchanged.
 */

export interface SessionUser {
  name: string;
  email: string;
  organization?: string;
  guest?: boolean;
}

interface StoredAccount {
  name: string;
  email: string;
  organization?: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

const ACCOUNTS_KEY = "decisiontwin.accounts.v1";
const SESSION_KEY = "decisiontwin.session.v1";
const SESSION_EVENT = "decisiontwin:session";

export class AuthError extends Error {
  constructor(
    message: string,
    readonly field?: "name" | "email" | "password"
  ) {
    super(message);
  }
}

function readAccounts(): Record<string, StoredAccount> {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAccounts(accounts: Record<string, StoredAccount>) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function toHex(buffer: ArrayBuffer | Uint8Array) {
  return Array.from(new Uint8Array(buffer))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPassword(password: string, salt: string) {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(digest);
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function passwordStrength(password: string) {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  const level = Math.min(4, score);
  const labels = ["Too short", "Weak", "Fair", "Good", "Strong"];

  return { level, label: labels[level] };
}

function persistSession(user: SessionUser, remember: boolean) {
  const value = JSON.stringify(user);

  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);

  (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, value);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function getSession(): SessionUser | null {
  try {
    const raw =
      sessionStorage.getItem(SESSION_KEY) ??
      localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export async function signUp(input: {
  name: string;
  email: string;
  organization?: string;
  password: string;
}): Promise<SessionUser> {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);

  if (name.length < 2) {
    throw new AuthError("Enter your full name.", "name");
  }

  if (!isValidEmail(email)) {
    throw new AuthError("Enter a valid email address.", "email");
  }

  if (input.password.length < 8) {
    throw new AuthError(
      "Use at least 8 characters for your password.",
      "password"
    );
  }

  const accounts = readAccounts();

  if (accounts[email]) {
    throw new AuthError(
      "An account with this email already exists. Sign in instead.",
      "email"
    );
  }

  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));

  accounts[email] = {
    name,
    email,
    organization: input.organization?.trim() || undefined,
    salt,
    passwordHash: await hashPassword(input.password, salt),
    createdAt: new Date().toISOString(),
  };

  writeAccounts(accounts);

  const user: SessionUser = {
    name,
    email,
    organization: accounts[email].organization,
  };

  persistSession(user, true);
  return user;
}

export async function signIn(input: {
  email: string;
  password: string;
  remember: boolean;
}): Promise<SessionUser> {
  const email = normalizeEmail(input.email);

  if (!isValidEmail(email)) {
    throw new AuthError("Enter a valid email address.", "email");
  }

  if (!input.password) {
    throw new AuthError("Enter your password.", "password");
  }

  const account = readAccounts()[email];
  const hash = account
    ? await hashPassword(input.password, account.salt)
    : null;

  if (!account || hash !== account.passwordHash) {
    throw new AuthError("Incorrect email or password.");
  }

  const user: SessionUser = {
    name: account.name,
    email: account.email,
    organization: account.organization,
  };

  persistSession(user, input.remember);
  return user;
}

export function continueAsGuest(): SessionUser {
  const user: SessionUser = {
    name: "Guest analyst",
    email: "guest@decisiontwin.demo",
    guest: true,
  };

  persistSession(user, false);
  return user;
}

export function signOut() {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join("");
}

export function useSession() {
  const [user, setUser] = useState<SessionUser | null>(getSession);

  useEffect(() => {
    const update = () => setUser(getSession());
    window.addEventListener(SESSION_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(SESSION_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  return user;
}
