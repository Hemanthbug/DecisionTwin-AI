import { lazy, Suspense, useEffect } from "react";

import { BrainCircuit } from "lucide-react";

import LandingPage from "./site/LandingPage";
import { navigate, useRoute } from "./site/router";
import { signOut, useSession } from "./site/auth";

import "./styles/site.css";
import "./styles/upload.css";

const AboutPage = lazy(() => import("./site/AboutPage"));
const AuthPage = lazy(() => import("./site/AuthPage"));
const App = lazy(() => import("./App"));
const UploadPage = lazy(() => import("./upload/UploadPage"));

const titles = {
  home: "DecisionTwin AI | Retail Decision Intelligence",
  about: "About us | DecisionTwin AI",
  signin: "Sign in | DecisionTwin AI",
  signup: "Create account | DecisionTwin AI",
  app: "Dashboard | DecisionTwin AI",
  upload: "Data Studio | DecisionTwin AI",
} as const;

function PageLoader() {
  return (
    <div className="loading-screen">
      <BrainCircuit size={48} className="blue-text" />
      <h1>DecisionTwin AI</h1>
      <p>Loading…</p>
    </div>
  );
}

export default function Root() {
  const { route, section } = useRoute();
  const user = useSession();

  const needsAuth = (route === "app" || route === "upload") && !user;
  const alreadySignedIn =
    (route === "signin" || route === "signup") && Boolean(user && !user.guest);

  useEffect(() => {
    document.title = titles[route];
  }, [route]);

  useEffect(() => {
    if (needsAuth) navigate("signin");
    if (alreadySignedIn) navigate("app");
  }, [needsAuth, alreadySignedIn]);

  if (needsAuth || alreadySignedIn) return <PageLoader />;

  return (
    <Suspense fallback={<PageLoader />}>
      {route === "home" && <LandingPage section={section} />}
      {route === "about" && <AboutPage />}
      {(route === "signin" || route === "signup") && (
        <AuthPage mode={route} />
      )}
      {route === "upload" && user && <UploadPage user={user} />}
      {route === "app" && user && (
        <App
          user={user}
          onSignOut={() => {
            // Leave the protected route first so the auth guard
            // does not redirect to sign-in when the session clears.
            window.addEventListener("hashchange", signOut, { once: true });
            navigate("home");
          }}
        />
      )}
    </Suspense>
  );
}
