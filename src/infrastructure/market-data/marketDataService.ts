import { yahooMarketDataProvider } from './providers/yahooProvider';
import { amfiMarketDataProvider } from './providers/amfiProvider';
import { mcxGoldDataProvider } from './providers/mcxProvider';
import { getCachedQuote, getStaleQuote, setCachedQuote } from './marketDataCache';
import { SYMBOL_ALIASES } from '../../utils/constants';
import { Holding, LiveStockQuote } from '../../types/portfolio';
import { invokeFunction } from '../../utils/apiClient';

export class MarketDataService {
  private inFlightStockPromise: Promise<{
    priceMap: Record<string, LiveStockQuote>;
    failedSymbols: string[];
  }> | null = null;

  async fetchLiveStockPrices(
    holdings: Holding[]
  ): Promise<{ priceMap: Record<string, LiveStockQuote>; failedSymbols: string[] }> {
    if (holdings.length === 0) return { priceMap: {}, failedSymbols: [] };

    // Deduplicate concurrent in-flight calls
    if (this.inFlightStockPromise) {
      return this.inFlightStockPromise;
    }

    this.inFlightStockPromise = (async () => {
      try {
        const queryItems: { ticker: string; yahooSymbol: string; candidates: string[] }[] = [];

        holdings.forEach((h) => {
          const cleanTicker = (h.ticker || '').toUpperCase().trim();
          const cleanYahoo = (h.yahooSymbol || '').toUpperCase().trim();
          const aliasCandidates = SYMBOL_ALIASES[cleanTicker] || [];
          const candidates = Array.from(
            new Set([cleanYahoo, `${cleanTicker}.NS`, ...aliasCandidates])
          ).filter(Boolean);

          queryItems.push({
            ticker: h.ticker,
            yahooSymbol: h.yahooSymbol,
            candidates,
          });
        });

        const allCandidates = Array.from(
          new Set(queryItems.flatMap((item) => item.candidates))
        );

        const quotesMap = new Map<string, LiveStockQuote>();
        try {
          // Tier 1: Live Primary Provider
          const liveQuotes = await yahooMarketDataProvider.getQuotes(allCandidates);
          liveQuotes.forEach((v, k) => {
            if (v.ltp !== null && v.todayPct !== null) {
              quotesMap.set(k, {
                ltp: v.ltp,
                todayPct: v.todayPct,
                dayHigh: v.dayHigh,
                dayLow: v.dayLow,
                prevClose: v.prevClose,
              });
            }
          });
        } catch {
          // Network failed; fallback to cache tiers below
        }

        const priceMap: Record<string, LiveStockQuote> = {};
        const failedSymbols: string[] = [];

        queryItems.forEach((item) => {
          let resolvedQuote: LiveStockQuote | undefined;

          for (const cand of item.candidates) {
            // Tier 1 Check
            const q = quotesMap.get(cand.toUpperCase());
            if (q && q.ltp !== null && q.todayPct !== null) {
              resolvedQuote = {
                ltp: q.ltp,
                todayPct: q.todayPct,
                dayHigh: q.dayHigh,
                dayLow: q.dayLow,
                prevClose: q.prevClose,
              };
              setCachedQuote(cand, q.ltp, q.todayPct, q.dayHigh, q.dayLow, q.prevClose);
              break;
            }
            // Tier 2: Fresh In-Memory TTL Cache
            const cached = getCachedQuote(cand);
            if (cached) {
              resolvedQuote = cached;
              break;
            }
            // Tier 3: Last-Known Stale Quote
            const stale = getStaleQuote(cand);
            if (stale) {
              resolvedQuote = stale;
              break;
            }
          }

          if (resolvedQuote) {
            priceMap[item.yahooSymbol] = resolvedQuote;
          } else {
            failedSymbols.push(item.ticker);
          }
        });

        return { priceMap, failedSymbols };
      } finally {
        this.inFlightStockPromise = null;
      }
    })();

    return this.inFlightStockPromise;
  }

  async fetchMutualFundNAV(schemeCode: string) {
    return amfiMarketDataProvider.getNAV(schemeCode);
  }

  async fetchMutualFundNAVsBatch(schemeCodes: string[]) {
    return amfiMarketDataProvider.getNAVsBatch(schemeCodes);
  }

  /**
   * Fetches AMFI mutual fund NAVs through the Edge Function cache first
   * (`market_price_cache`), falling back to client AMFI lookups and stale cache.
   */
  async fetchMutualFundNAVsServerWarm(
    schemeCodes: string[]
  ): Promise<{ navMap: Record<string, number>; staleSchemes: Set<string> }> {
    const clean = Array.from(new Set(schemeCodes.map((c) => c.trim()).filter(Boolean)));
    const navMap: Record<string, number> = {};
    const staleSchemes = new Set<string>();
    if (clean.length === 0) return { navMap, staleSchemes };

    try {
      const res = await invokeFunction<{ mfNavs?: Record<string, number> }>('market-data', {
        method: 'POST',
        body: { symbols: [], mfSchemes: clean },
      });
      if (res?.mfNavs) {
        for (const [code, nav] of Object.entries(res.mfNavs)) {
          if (typeof nav === 'number' && nav > 0) {
            navMap[code] = nav;
            setCachedQuote(`AMFI:${code}`, nav, 0);
          }
        }
      }
    } catch {
      // Fallback to client AMFI batch below
    }

    const missing = clean.filter((code) => navMap[code] === undefined);
    if (missing.length > 0) {
      const batch = await amfiMarketDataProvider.getNAVsBatch(missing);
      batch.forEach((quote, code) => {
        navMap[code] = quote.nav;
      });
      for (const code of missing) {
        if (navMap[code] === undefined) {
          const stale = getStaleQuote(`AMFI:${code}`);
          if (stale && stale.ltp > 0) {
            navMap[code] = stale.ltp;
          }
          staleSchemes.add(code);
        }
      }
    }

    return { navMap, staleSchemes };
  }

  private inFlightGoldPromise: ReturnType<typeof mcxGoldDataProvider.getGoldSpotRate> | null = null;

  async fetchGoldBullionRate() {
    if (this.inFlightGoldPromise) return this.inFlightGoldPromise;
    this.inFlightGoldPromise = mcxGoldDataProvider.getGoldSpotRate().finally(() => {
      this.inFlightGoldPromise = null;
    });
    return this.inFlightGoldPromise;
  }
}

export const marketDataService = new MarketDataService();
