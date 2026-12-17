import { AuthGate } from "./auth";
import { useRoute } from "./router";
import { ProgramList } from "./ProgramList";
import { ProgramPage } from "./ProgramPage";
import { GrantsPage } from "./GrantsPage";

export function App() {
  const route = useRoute();
  return (
    <AuthGate>
      {(email, signOut) => (
        <div className="app">
          <header className="topbar no-print">
            <a href="#/" className="brand">
              <img src="/e4e-logo.png" alt="Echoes for Excellence logo" />
              <span>E4E Program Tracker</span>
            </a>
            <nav className="topnav">
              <a href="#/" className={route.page !== "grants" ? "active" : ""}>Programs</a>
              <a href="#/grants" className={route.page === "grants" ? "active" : ""}>Grants</a>
            </nav>
            <span className="spacer" />
            <span className="muted small">{email}</span>
            <button className="link" onClick={signOut}>Sign out</button>
          </header>
          <main>
            {route.page === "list" ? (
              <ProgramList />
            ) : route.page === "grants" ? (
              <GrantsPage />
            ) : (
              <ProgramPage key={route.id} id={route.id} tab={route.tab} sessionNumber={route.session} />
            )}
          </main>
        </div>
      )}
    </AuthGate>
  );
}
