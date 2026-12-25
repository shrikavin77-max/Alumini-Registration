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
  return <Event route={route} />;
}
