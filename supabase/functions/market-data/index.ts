import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

import {
  getCorsHeaders,
  timingSafeEqual,
  verifySessionToken,
  getRateLimitKeys,
  checkDualRateLimit,
  recordFailedAttempts,
  clearRateLimits,
} from "../_shared/auth.ts";

interface SymbolRequest {
  ticker: string;
  yahooSymbol: string;
}

interface QuoteResult {
  ticker: string;
  ltp: number | null;
  todayPct: number | null;
  dayHigh?: number | null;
  dayLow?: number | null;
  prevClose?: number | null;
  error?: string;
}

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

async function fetchQuote(ticker: string, yahooSymbol: string): Promise<Omit<QuoteResult, "ticker">> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=1d&interval=1d`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (!res.ok) {
      return { ltp: null, todayPct: null, error: `HTTP ${res.status}` };
    }

    const data = await res.json();
    const meta = data?.chart?.result?.[0]?.meta;

    if (!meta) {
      return { ltp: null, todayPct: null, error: "no meta data" };
    }

    const ltp: number = meta.regularMarketPrice ?? meta.previousClose;
    const prevClose: number = meta.chartPreviousClose ?? meta.previousClose;
    const dayHigh: number | null = typeof meta.regularMarketDayHigh === 'number' ? meta.regularMarketDayHigh : null;
    const dayLow: number | null = typeof meta.regularMarketDayLow === 'number' ? meta.regularMarketDayLow : null;
    const todayPct = prevClose && ltp ? ((ltp - prevClose) / prevClose) * 100 : null;

    return { ltp, todayPct, dayHigh, dayLow, prevClose };
  } catch (e: unknown) {
    return { ltp: null, todayPct: null, error: e instanceof Error ? e.message : String(e) };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchAmfiNav(schemeCode: string): Promise<{ schemeCode: string; nav: number | null }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(schemeCode)}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return { schemeCode, nav: null };
    const json = await res.json();
    const rawNav = json?.data?.[0]?.nav;
    const nav = rawNav !== undefined ? parseFloat(String(rawNav)) : NaN;
    return { schemeCode, nav: Number.isFinite(nav) && nav > 0 ? nav : null };
  } catch {
    return { schemeCode, nav: null };
  } finally {
    clearTimeout(timeoutId);
  }
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  // Server-side PIN verification (Fail Closed) with rate-limiting
  const serverPinHash = Deno.env.get("APP_PIN_HASH");
  if (!serverPinHash) {
    return new Response(JSON.stringify({ error: "Server PIN configuration missing" }), {
      status: 503,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }

  let isValid = false;

  // 1. Fast-path: Verify ephemeral signed session token in memory (zero DB queries)
  const sessionToken = req.headers.get("X-Session-Token") || req.headers.get("x-session-token");
  if (sessionToken) {
    isValid = await verifySessionToken(sessionToken, serverPinHash);
  }

  // 2. Fallback to X-App-Pin verification + DB rate limiting only when needed
  if (!isValid) {
    const rateKeys = getRateLimitKeys(req);
    const rateCheck = await checkDualRateLimit(supabase, rateKeys);
    if (!rateCheck.allowed) {
      return new Response(
        JSON.stringify({
          error: `Too many failed attempts. Please try again in ${rateCheck.retryAfterSeconds} seconds.`,
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        }),
        {
          status: 429,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "Retry-After": String(rateCheck.retryAfterSeconds),
          },
        }
      );
    }

    const clientPin = req.headers.get("X-App-Pin");
    if (clientPin) {
      if (timingSafeEqual(clientPin, serverPinHash)) {
        isValid = true;
      } else {
        try {
          const msgBuffer = new TextEncoder().encode(serverPinHash);
          const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
          const hashArray = Array.from(new Uint8Array(hashBuffer));
          const hashedServerPin = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
          if (timingSafeEqual(clientPin, hashedServerPin)) {
            isValid = true;
          }
        } catch (e) {
          console.error("Error hashing server PIN:", e);
        }
      }
    }

    if (!isValid) {
      await recordFailedAttempts(supabase, rateKeys);
      return new Response(JSON.stringify({ error: "Unauthorized: Invalid PIN" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    await clearRateLimits(supabase, rateKeys);
  }

  try {
    const body = await req.json();
    const { symbols = [], mfSchemes = [] }: { symbols?: SymbolRequest[]; mfSchemes?: string[] } = body || {};

    if (!Array.isArray(symbols) || !Array.isArray(mfSchemes)) {
      return new Response(JSON.stringify({ error: "symbols and mfSchemes must be arrays" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (symbols.length > 100) {
      return new Response(JSON.stringify({ error: "Too many symbols requested (max 100 allowed per request)" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const yahooSymbols = symbols.map(s => s.yahooSymbol);

    // Fetch cached prices from database cache table
    const { data: cachedPrices, error: cacheErr } = await supabase
      .from("market_price_cache")
      .select("*")
      .in("yahoo_symbol", yahooSymbols);

    if (cacheErr) {
      console.error("Cache fetch error (falling back to live):", cacheErr);
    }

    const now = Date.now();
    const cacheAgeLimitMs = 2 * 60 * 1000; // 2 minutes cache duration

    const freshCache = (cachedPrices || []).filter(c => {
      const updatedAt = new Date(c.updated_at).getTime();
      return (now - updatedAt) < cacheAgeLimitMs;
    });

    const results: QuoteResult[] = [];
    const symbolsToFetch: SymbolRequest[] = [];

    symbols.forEach(s => {
      const cached = freshCache.find(c => c.yahoo_symbol === s.yahooSymbol);
      if (cached) {
        results.push({
          ticker: s.ticker,
          ltp: Number(cached.ltp),
          todayPct: Number(cached.today_pct),
        });
      } else {
        symbolsToFetch.push(s);
      }
    });

    if (symbolsToFetch.length > 0) {
      const fetchedResults = await Promise.all(
        symbolsToFetch.map(async ({ ticker, yahooSymbol }) => {
          const quote = await fetchQuote(ticker, yahooSymbol);
          return { ticker, yahooSymbol, ...quote };
        })
      );

      // Write valid fetched results to database cache table
      const cacheUpserts = fetchedResults
        .filter(r => r.ltp !== null && r.todayPct !== null)
        .map(r => ({
          yahoo_symbol: r.yahooSymbol,
          ltp: r.ltp,
          today_pct: r.todayPct,
          updated_at: new Date().toISOString()
        }));

      if (cacheUpserts.length > 0) {
        const { error: upsertErr } = await supabase
          .from("market_price_cache")
          .upsert(cacheUpserts, { onConflict: "yahoo_symbol" });

        if (upsertErr) {
          console.error("Failed to upsert cache:", upsertErr);
        }
      }

      fetchedResults.forEach(r => {
        results.push({
          ticker: r.ticker,
          ltp: r.ltp,
          todayPct: r.todayPct,
          dayHigh: r.dayHigh ?? null,
          dayLow: r.dayLow ?? null,
          prevClose: r.prevClose ?? null,
          ...(r.error ? { error: r.error } : {}),
        });
      });
    }

    // Optional server-side AMFI mutual fund NAV caching (15-min TTL under AMFI:<schemeCode>)
    const mfNavs: Record<string, number> = {};
    const cleanSchemes = Array.from(
      new Set(mfSchemes.map((s) => String(s || "").trim()).filter((s) => /^\d{4,10}$/.test(s)))
    ).slice(0, 50);

    if (cleanSchemes.length > 0) {
      const cacheKeys = cleanSchemes.map((c) => `AMFI:${c}`);
      const { data: cachedAmfi } = await supabase
        .from("market_price_cache")
        .select("yahoo_symbol,ltp,updated_at")
        .in("yahoo_symbol", cacheKeys);

      const amfiTtlMs = 15 * 60 * 1000;
      const amfiMap = new Map<string, { ltp: number; updatedAt: number }>();
      for (const row of cachedAmfi || []) {
        amfiMap.set(row.yahoo_symbol, {
          ltp: Number(row.ltp),
          updatedAt: new Date(row.updated_at).getTime(),
        });
      }

      const staleCodes: string[] = [];
      for (const code of cleanSchemes) {
        const hit = amfiMap.get(`AMFI:${code}`);
        if (hit && hit.ltp > 0 && now - hit.updatedAt < amfiTtlMs) {
          mfNavs[code] = hit.ltp;
        } else {
          staleCodes.push(code);
        }
      }

      if (staleCodes.length > 0) {
        const fetchedAmfi = await Promise.all(staleCodes.map((code) => fetchAmfiNav(code)));
        const amfiUpserts = fetchedAmfi
          .filter((r) => r.nav !== null && r.nav > 0)
          .map((r) => {
            mfNavs[r.schemeCode] = r.nav!;
            return {
              yahoo_symbol: `AMFI:${r.schemeCode}`,
              ltp: r.nav!,
              today_pct: 0,
              updated_at: new Date().toISOString(),
            };
          });
        if (amfiUpserts.length > 0) {
          await supabase.from("market_price_cache").upsert(amfiUpserts, { onConflict: "yahoo_symbol" });
        }
      }
    }

    return new Response(JSON.stringify({ data: results, ...(cleanSchemes.length > 0 ? { mfNavs } : {}) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: unknown) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
