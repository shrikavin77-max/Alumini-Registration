export class ResponseError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export async function request(
  op: string,
  payload: object = {},
  token?: string,
  signal?: AbortSignal,
) {
  const retryable = ["register", "assist"].includes(op);
  for (let i = 0; ; i++) {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      op === "ticket" ? 8000 : 12000,
    );
    const cancel = () => controller.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) cancel();
    try {
      const res = await fetch("/api", {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: JSON.stringify({ op, ...payload }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = await res.text();
        let message = "The service is temporarily unavailable. Please retry.";
        if (res.headers.get("content-type")?.includes("application/json"))
          message = JSON.parse(text).error || message;
        throw new ResponseError(message, res.status);
      }
      const value = await res.json();
      if (
        (op === "register" || op === "assist") &&
        !Number.isSafeInteger(value?.n)
      )
        throw Error("No confirmation");
      if (
        op === "ticket" &&
        value !== null &&
        (!Number.isSafeInteger(value?.n) ||
          value.n < 1 ||
          typeof value.name !== "string" ||
          typeof value.dept !== "string" ||
          !Number.isInteger(value.batch))
      )
        throw Error("Invalid ticket response");
      return value;
    } catch (e) {
      if (e instanceof ResponseError && e.status < 500 && e.status !== 408)
        throw e;
      if (!retryable || i >= 2 || !navigator.onLine) {
        if (e instanceof ResponseError) throw e;
        throw Error(
          controller.signal.aborted
            ? "The request timed out. Please retry."
            : "Unable to connect. Check your connection and try again.",
        );
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
    await new Promise((resolve) =>
      setTimeout(resolve, 500 * 2 ** i + Math.random() * 350),
    );
  }
}
