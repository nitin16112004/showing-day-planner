import "server-only";

const MAX_BOOKING_SIZE = 2048;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

const responseHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export function jsonResponse(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: responseHeaders });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    const { status, code, message, fields } = error;
    return jsonResponse({ error: { code, message, ...(fields && { fields }) } }, status);
  }
  console.error("An unexpected application API error occurred.");
  return jsonResponse({ error: { code: "unexpected_error", message: "Something went wrong. Please try again." } }, 500);
}

function enforceSameOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError(403, "invalid_origin", "Open the planner to save a showing.");
  }

  const origin = request.headers.get("origin");
  if (!origin) return;

  const serverUrl = new URL(request.url);
  const host = request.headers.get("host") ?? serverUrl.host;
  const protocol = process.env.VERCEL === "1" ? "https:" : serverUrl.protocol;
  if (origin !== `${protocol}//${host}`) {
    throw new ApiError(403, "invalid_origin", "Open the planner to save a showing.");
  }
}

export async function readBookingRequest(request: Request): Promise<unknown> {
  enforceSameOrigin(request);

  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    throw new ApiError(415, "unsupported_media_type", "Send the showing details as JSON.");
  }

  if (Number(request.headers.get("content-length")) > MAX_BOOKING_SIZE) {
    throw new ApiError(413, "request_too_large", "The showing details are too long.");
  }

  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "invalid_json", "Enter the showing details and try again.");

  const body = new Uint8Array(MAX_BOOKING_SIZE);
  let length = 0;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 3_000);
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      if (length + next.value.byteLength > MAX_BOOKING_SIZE) {
        void reader.cancel().catch(() => {});
        throw new ApiError(413, "request_too_large", "The showing details are too long.");
      }
      body.set(next.value, length);
      length += next.value.byteLength;
    }

    if (timedOut) throw new ApiError(408, "request_timeout", "The request took too long. Please try again.");
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body.subarray(0, length)));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "invalid_json", "The showing details could not be read. Please try again.");
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
}
