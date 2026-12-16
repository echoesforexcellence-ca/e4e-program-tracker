import { AuthGate } from "./auth";
import { useRoute } from "./router";
import { ProgramList } from "./ProgramList";
import { ProgramPage } from "./ProgramPage";

export function App() {
  const route = useRoute();
  return (
    <AuthGate>
      {(email, signOut) => (
        <div className="app">
          <header className="topbar no-print">
            <a href="#/" className="brand">E4E Program Tracker</a>
            <span className="spacer" />
            <span className="muted small">{email}</span>
            <button className="link" onClick={signOut}>Sign out</button>
          </header>
          <main>
            {route.page === "list" ? (
              <ProgramList />
            ) : (
              <ProgramPage key={route.id} id={route.id} tab={route.tab} sessionNumber={route.session} />
            )}
          </main>
        </div>
      )}
    </AuthGate>
  );
}
