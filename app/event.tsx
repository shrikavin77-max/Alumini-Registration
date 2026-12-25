"use client";
import dynamic from "next/dynamic";
import Registration from "./registration";
const Organiser = dynamic(() => import("./organiser"), {
  loading: () => <p role="status">Loading…</p>,
});
export default function Event({ route }: { route: string }) {
  if (route === "register" || route === "ticket") return <Registration />;
  return <Organiser r={route} />;
}
