export const LS_KEY = "kolonne_size_v1";
export const LS_KEY_NAME = "kolonne_name_v1";

export function getCrewSize(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch { return null; }
}
export function setCrewSize(n: number): void {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(LS_KEY, String(Math.max(1, Math.floor(n)))); } catch {}
}

export function getCrewName(): string | null {
  if (typeof window === "undefined") return null;
  try { return localStorage.getItem(LS_KEY_NAME); } catch { return null; }
}
export function setCrewName(name: string): void {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(LS_KEY_NAME, String(name || "").trim()); } catch {}
}