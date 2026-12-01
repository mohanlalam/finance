import { fetchAMFIScheme } from '../../../utils/amfiClient';
import { getStaleQuote, setCachedQuote } from '../marketDataCache';

export interface AMFIQuote {
  schemeCode: string;
  schemeName: string;
  nav: number;
  date?: string;
}

const AMFI_CACHE_TTL_MS = 15 * 60 * 1000;

export class AMFIMarketDataProvider {
  name = 'AMFI India';
  private cache = new Map<string, { quote: AMFIQuote; expiresAt: number }>();
  private inflight = new Map<string, Promise<AMFIQuote | null>>();

  async getNAV(schemeCode: string): Promise<AMFIQuote | null> {
    const code = schemeCode.trim();
    if (!code) return null;

    const cached = this.cache.get(code);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.quote;
    }

    const existing = this.inflight.get(code);
    if (existing) {
      return existing;
    }

    const req = (async () => {
      try {
        const details = await fetchAMFIScheme(code);
        if (details.latestNav === null) return null;
        const quote: AMFIQuote = {
          schemeCode: code,
          schemeName: details.schemeName,
          nav: details.latestNav,
        };
        this.cache.set(code, { quote, expiresAt: Date.now() + AMFI_CACHE_TTL_MS });
        setCachedQuote(`AMFI:${code}`, details.latestNav, 0);
        return quote;
      } catch {
        const stale = getStaleQuote(`AMFI:${code}`);
        if (stale && stale.ltp > 0) {
          return {
            schemeCode: code,
            schemeName: code,
            nav: stale.ltp,
          };
        }
        return null;
      } finally {
        this.inflight.delete(code);
      }
    })();

    this.inflight.set(code, req);
    return req;
  }

  async getNAVsBatch(schemeCodes: string[], concurrency = 4): Promise<Map<string, AMFIQuote>> {
    const unique = Array.from(new Set(schemeCodes.map((c) => c.trim()).filter(Boolean)));
    const result = new Map<string, AMFIQuote>();
    const step = Math.max(1, concurrency);

    for (let i = 0; i < unique.length; i += step) {
      const slice = unique.slice(i, i + step);
      const quotes = await Promise.all(slice.map((code) => this.getNAV(code)));
      quotes.forEach((q, idx) => {
        if (q) result.set(slice[idx], q);
      });
    }

    return result;
  }
}

export const amfiMarketDataProvider = new AMFIMarketDataProvider();
