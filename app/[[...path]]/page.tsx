import { cookies } from "next/headers";
import Event from "../event";
import { notFound, redirect } from "next/navigation";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const route = (await params).path?.join("/");
  if (!route) redirect("/register");
  if (
    ![
      "register",
      "ticket",
      "admin",
      "admin/attendance",
      "admin/settings",
      "admin/qr",
      "lucky-draw",
      "draw-history",
    ].includes(route)
  )
    notFound();

  if (route === "register" || route === "ticket") {
    const project = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const name = project?.startsWith("http://127.0.0.1:")
      ? "skcet26-" + new URL(project).port
      : "__Host-skcet26";
    const token = (await cookies()).get(name)?.value;
    return (
      <Event
        route={route}
        hasToken={!!token && /^[a-f0-9]{64}$/.test(token)}
        ended={Date.now() >= Date.parse("2026-12-27T00:00:00+05:30")}
      />
    );
  }
  return <Event route={route} />;
}
