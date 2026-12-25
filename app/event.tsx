"use client";
import dynamic from "next/dynamic";
import Registration from "./registration";
const Organiser = dynamic(() => import("./organiser"), {
  loading: () => <p role="status">Loading…</p>,
});
export default function Event({
  route,
  hasToken,
  ended,
}: {
  route: string;
  hasToken?: boolean;
  ended?: boolean;
}) {
  if (route === "register" || route === "ticket")
    return <Registration hasToken={hasToken} ended={ended} />;
  return <Organiser r={route} />;
}
