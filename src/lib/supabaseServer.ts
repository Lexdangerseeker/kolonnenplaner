import { createClient } from "@supabase/supabase-js";

export const supabaseAdmin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!, // kommt aus .env.local
    process.env.SUPABASE_SERVICE_ROLE!, // NUR serverseitig nutzen!
    { auth: { persistSession: false } },
  );
