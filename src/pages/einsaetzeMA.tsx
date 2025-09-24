import { useEffect } from "react";
import { useRouter } from "next/router";

export default function RedirectEinsaetzeMA() {
  const r = useRouter();
  useEffect(() => { r.replace("/einsaetzeMH"); }, [r]);
  return null;
}
