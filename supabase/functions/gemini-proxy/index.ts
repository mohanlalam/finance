import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

import {
  getCorsHeaders as getSharedCorsHeaders,
  timingSafeEqual,
  verifySessionToken,
  getRateLimitKeys,
  checkDualRateLimit,
  recordFailedAttempts,
  clearRateLimits,
} from "../_shared/auth.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

function getCorsHeaders(req: Request) {
  return getSharedCorsHeaders(req, ["X-Gemini-Key"]);
}

// Gemini proxy shares unified dual-tier IP+device rate limiting from _shared/auth.ts
const ALLOWED_GEMINI_MODELS = new Set([
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-1.5-flash",
  "gemini-1.5-pro",
]);

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Server-side PIN verification (Fail Closed)
  const serverPinHash = Deno.env.get("APP_PIN_HASH");
  if (!serverPinHash) {
    return new Response(JSON.stringify({ error: "Server PIN configuration missing" }), {
      status: 503,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let isValidPin = false;

  // 1. Fast-path: Check ephemeral signed session token purely in memory (zero DB calls)
  const sessionToken = req.headers.get("X-Session-Token") || req.headers.get("x-session-token");
  if (sessionToken) {
    isValidPin = await verifySessionToken(sessionToken, serverPinHash);
  }

  // 2. Fallback to PIN verification + rate limiting only when no valid session token is present
  if (!isValidPin) {
    const rateKeys = getRateLimitKeys(req);
    const { allowed, retryAfterSeconds } = await checkDualRateLimit(supabase, rateKeys, 20, 60, 60_000);
    if (!allowed) {
      return new Response(
        JSON.stringify({
          error: "Rate limit exceeded. Please try again later.",
          retryAfter: retryAfterSeconds,
        }),
        {
          status: 429,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "Retry-After": String(retryAfterSeconds),
          },
        }
      );
    }

    const clientPin = req.headers.get("X-App-Pin");
    if (clientPin) {
      if (timingSafeEqual(clientPin, serverPinHash)) {
        isValidPin = true;
      } else {
        try {
          const msgBuffer = new TextEncoder().encode(serverPinHash);
          const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
          const hashArray = Array.from(new Uint8Array(hashBuffer));
          const hashedServerPin = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
          if (timingSafeEqual(clientPin, hashedServerPin)) {
            isValidPin = true;
          }
        } catch (e) {
          console.error("Error hashing server PIN:", e);
        }
      }
    }

    if (!isValidPin) {
      await recordFailedAttempts(supabase, rateKeys, 60_000);
      return new Response(JSON.stringify({ error: "Unauthorized: Invalid PIN" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await clearRateLimits(supabase, rateKeys);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { action, payload, model = "gemini-2.0-flash" } = body;

    // Resolve API key: prefer server-side secret, fallback to client-supplied header/body key
    const serverKey = Deno.env.get("GEMINI_API_KEY")?.trim();
    const clientKey = req.headers.get("X-Gemini-Key")?.trim() || body.apiKey?.trim();
    const apiKey = serverKey || clientKey;

    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error: "Gemini API Key is not configured on server or client.",
        }),
        {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Action: models
    if (action === "models") {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
      const res = await fetch(endpoint);
      const data = await res.json();
      return new Response(JSON.stringify(data), {
        status: res.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Action: generate
    if (action === "generate" && payload) {
      const requestedModel = typeof model === "string" && ALLOWED_GEMINI_MODELS.has(model.trim())
        ? model.trim()
        : "gemini-2.0-flash";
      const candidateModels = [
        requestedModel,
        "gemini-2.0-flash",
        "gemini-1.5-flash",
        "gemini-2.0-flash-lite",
        "gemini-1.5-pro",
      ];
      const uniqueModels = [...new Set(candidateModels)];

      let lastResponse: Response | null = null;
      let lastData: Record<string, unknown> | null = null;

      for (const m of uniqueModels) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

          const data = await res.json();
          lastResponse = res;
          lastData = data;

          if (res.ok && data?.candidates?.[0]?.content?.parts?.[0]?.text) {
            return new Response(JSON.stringify(data), {
              status: 200,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }

          if (res.status === 429) {
            console.warn(`[gemini-proxy] Model ${m} rate-limited (429), trying next candidate model...`);
            continue;
          }
        } catch (_err) {
          // Try next model
        }
      }

      return new Response(
        JSON.stringify(lastData || { error: "Failed to generate content with available models." }),
        {
          status: lastResponse?.status || 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    return new Response(
      JSON.stringify({ error: "Invalid action. Supported: 'models', 'generate'" }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
