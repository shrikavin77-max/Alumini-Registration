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

export function collegeEmail(email?: string) {
  return !!email && /^25ad[0-9]{3}@skcet[.]ac[.]in$/i.test(email);
}
export async function approved(jwt: string) {
  const db = database();
  const {
    data: { user },
  } = await db.auth.getUser(jwt);
  if (!user || !collegeEmail(user.email)) return false;
  const { data, error } = await db.rpc("meet_api", {
    op: "host",
    actor: user.id,
    payload: {},
  });
  return !error && Array.isArray(data);
}
