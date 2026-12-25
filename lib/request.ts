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
) {
  const retryable = ["register", "assist", "ticket"].includes(op);
  for (let i = 0; ; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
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
    }
    await new Promise((resolve) =>
      setTimeout(resolve, 500 * 2 ** i + Math.random() * 350),
    );
  }
}
