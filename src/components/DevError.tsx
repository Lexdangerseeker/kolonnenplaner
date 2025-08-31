// src/components/DevError.tsx
import { Component, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { error?: Error };

export default class DevErrorBoundary extends Component<Props, State> {
  state: State = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: any) {
    console.error("Admin crash", error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <main style={{ padding: 16, color: "#b91c1c" }}>
          <h1>Admin-Fehler</h1>
          <pre style={{ whiteSpace: "pre-wrap" }}>
            {String(this.state.error?.message || this.state.error)}
          </pre>
          <p style={{ fontSize: 12, opacity: 0.7 }}>
            Details in der Browser-Konsole. Prüfe .env.local
            (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY).
          </p>
        </main>
      );
    }
    return this.props.children;
  }
}
