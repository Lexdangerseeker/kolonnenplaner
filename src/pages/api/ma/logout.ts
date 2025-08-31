// src/pages/api/ma/logout.ts
import type { NextApiRequest, NextApiResponse } from "next";

// Für PIN-Only-Flow nicht benötigt. Wir geben 404 zurück.
export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  return res.status(404).json({ error: "Not used in PIN-only mode." });
}
