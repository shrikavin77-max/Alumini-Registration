import { createClient } from "@supabase/supabase-js";
export function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !url ||
    !secret ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    secret === process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )
    throw Error("Missing configuration");
  if (
    process.env.VERCEL &&
    (!url.startsWith("https://") ||
      !process.env.NEXT_PUBLIC_EVENT_URL?.startsWith("https://") ||
      new URL(process.env.NEXT_PUBLIC_EVENT_URL).origin !==
        process.env.NEXT_PUBLIC_EVENT_URL)
  )
    throw Error("Invalid deployment");
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
