import { useState } from "react";

export default function Login() {
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg(null);
    try {
      // Falls dein API-Handler andere Felder erwartet, hier anpassen:
      const res = await fetch("/api/ma/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code, pin }),
      });
      const bodyText = await res.text();

      // Direkt danach die Session prüfen:
      const sessRes = await fetch("/api/ma/session", { credentials: "include" });
      const sess = await sessRes.json().catch(() => ({ error: "no json" }));

      setMsg(
        `Login: ${res.status} ${res.ok ? "OK" : "FAILED"}\n` +
        `Antwort: ${bodyText}\n\n` +
        `Session (${sessRes.status}): ${JSON.stringify(sess)}`
      );
    } catch (err: any) {
      setMsg(err?.message ?? String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 520, margin: "40px auto", padding: 16 }}>
      <h1 style={{ fontSize: 24, marginBottom: 12 }}>Mitarbeiter-Login (lokal)</h1>
      <form onSubmit={submit}>
        <label style={{ display: "block", marginBottom: 10 }}>
          Code / Personalnummer
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            style={{ width: "100%", padding: 8, marginTop: 4 }}
          />
        </label>
        <label style={{ display: "block", marginBottom: 10 }}>
          PIN
          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            style={{ width: "100%", padding: 8, marginTop: 4 }}
          />
        </label>
        <button type="submit" disabled={loading} style={{ padding: "8px 12px" }}>
          {loading ? "Bitte warten…" : "Anmelden"}
        </button>
      </form>
      {msg && (
        <pre style={{ whiteSpace: "pre-wrap", background: "#f3f3f3", padding: 8, marginTop: 12 }}>
          {msg}
        </pre>
      )}
    </main>
  );
}
