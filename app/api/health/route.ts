import { database } from "../../../lib/server";
export async function GET() {
  let ok = false;
  try {
    const { data, error } = await database()
      .rpc("meet_api", { op: "health", actor: null, payload: {} })
      .abortSignal(AbortSignal.timeout(4000));
    ok = !error && data === true;
  } catch {
    ok = false;
  }
  return Response.json(
    { ok },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
