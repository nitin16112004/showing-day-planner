import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "./api";

let client: SupabaseClient | undefined;

function isPrivilegedKey(value: string): boolean {
  if (/^sb_secret_[\w-]+$/.test(value)) return true;
  if (!/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) return false;
  try {
    const payload = JSON.parse(Buffer.from(value.split(".")[1], "base64url").toString("utf-8"));
    return payload?.role === "service_role";
  } catch {
    return false;
  }
}

export function getSupabase(): SupabaseClient {
  if (client) return client;

  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const url = process.env.SUPABASE_URL?.trim();
  const parsed = url ? URL.parse(url) : null;
  const isLocalHttp = parsed?.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
  const validUrl = parsed && (parsed.protocol === "https:" || isLocalHttp) &&
    parsed.pathname === "/" && !parsed.username && !parsed.password && !parsed.search && !parsed.hash;
  if (!validUrl || !secretKey || !isPrivilegedKey(secretKey)) {
    throw new ApiError(503, "database_unavailable", "Showing storage is unavailable. Please try again later.");
  }

  client = createClient(parsed.origin, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(3_000);
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetch(input, { ...init, signal, cache: "no-store", redirect: "error" });
      },
    },
  });
  return client;
}

export function databaseError(operation: string): ApiError {
  console.error(`Supabase operation failed: ${operation}.`);
  return new ApiError(503, "database_unavailable", "Showing storage is unavailable. Please try again later.");
}
