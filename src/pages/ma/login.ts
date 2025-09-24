// src/pages/ma/login.ts
import type { GetServerSideProps } from "next";

/**
 * Erzwingt SSR, damit Next die Seite nicht statisch prerendert.
 * So vermeiden wir Build-Fehler wie "Cannot read properties of undefined (setHeader/status)".
 */
export const getServerSideProps: GetServerSideProps = async () => {
  return { props: {} };
};

export default function LoginPage() {
  // Deine UI/Komponenten für den Login können hier gerendert werden.
  // Die eigentliche Session-/Cookie-Logik liegt in der API-Route: /api/ma/login
  return null;
}
