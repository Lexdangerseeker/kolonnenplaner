import type { NextApiRequest, NextApiResponse } from "next";

export function assertBasicAuth(req: NextApiRequest, res: NextApiResponse) {
  const hdr = req.headers.authorization || "";
  const u = process.env.BASIC_AUTH_USER || "";
  const p = process.env.BASIC_AUTH_PASS || "";

  if (!hdr.startsWith("Basic ") || !u) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Admin"');
    res.status(401).end("Unauthorized");
    return false;
  }
  const [user, pass] = Buffer.from(hdr.slice(6), "base64")
    .toString("utf8")
    .split(":", 2);
  if (user !== u || pass !== p) {
    res.status(401).end("Unauthorized");
    return false;
  }
  return true;
}
