import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { Portfolio } from '../../../types/portfolio';
import { marketDataService } from '../../../infrastructure/market-data/marketDataService';
import { portfolioCalculationService } from '../services/portfolioCalculationService';
import { STOCK_PRICE_CACHE_TTL, VISIBILITY_REFRESH_COOLDOWN, AUTO_REFRESH_INTERVAL } from '../../../utils/constants';

interface UsePortfolioRefreshOptions {
  portfolios: Portfolio[];
  setPortfolios: React.Dispatch<React.SetStateAction<Portfolio[]>>;
  onReload: () => Promise<void>;
}

export function usePortfolioRefresh({
  portfolios,
  setPortfolios,
  onReload,
}: UsePortfolioRefreshOptions) {
  const [priceStatus, setPriceStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [failedSymbols, setFailedSymbols] = useState<string[]>([]);
  const [lastPriceFetch, setLastPriceFetchState] = useState<Date | null>(() => {
    try {
      const saved = localStorage.getItem('finance_last_price_fetch');
      return saved ? new Date(saved) : null;
    } catch {
      return null;
    }
  });

  const lastPriceFetchRef = useRef<Date | null>(lastPriceFetch);
  useEffect(() => {
    lastPriceFetchRef.current = lastPriceFetch;
  }, [lastPriceFetch]);

  const setLastPriceFetch = useCallback((date: Date) => {
    lastPriceFetchRef.current = date;
    setLastPriceFetchState(date);
    try {
      localStorage.setItem('finance_last_price_fetch', date.toISOString());
    } catch {
      // ignore
    }
  }, []);

  const isPriceStale = lastPriceFetch
    ? Date.now() - lastPriceFetch.getTime() > STOCK_PRICE_CACHE_TTL
    : true;

  const portfoliosRef = useRef(portfolios);
  useEffect(() => {
    portfoliosRef.current = portfolios;
  }, [portfolios]);

  const refreshPrices = useCallback(
    async (targetPortfolios?: Portfolio[] | unknown) => {
      const currentList = Array.isArray(targetPortfolios) ? targetPortfolios : portfoliosRef.current;
      if (!Array.isArray(currentList)) return;
      const allHoldings = currentList.flatMap((p) => p.holdings || []);
      const allMfSchemes = Array.from(
        new Set(
          currentList
            .flatMap((p) => p.sipAccounts || [])
            .map((s) => (s.mf_scheme_code || '').trim())
            .filter(Boolean)
        )
      );
      if (allHoldings.length === 0 && allMfSchemes.length === 0) return;

      setPriceStatus('loading');
      try {
        const [stockRes, mfRes] = await Promise.all([
          allHoldings.length > 0
            ? marketDataService.fetchLiveStockPrices(allHoldings)
            : Promise.resolve({ priceMap: {}, failedSymbols: [] as string[] }),
          allMfSchemes.length > 0
            ? marketDataService.fetchMutualFundNAVsServerWarm(allMfSchemes)
            : Promise.resolve({ navMap: {} as Record<string, number>, staleSchemes: new Set<string>() }),
        ]);
        setFailedSymbols(stockRes.failedSymbols);

        setPortfolios((prev) => {
          let updated =
            allHoldings.length > 0
              ? portfolioCalculationService.applyLivePrices(prev, stockRes.priceMap)
              : prev;
          if (Object.keys(mfRes.navMap).length > 0 || mfRes.staleSchemes.size > 0) {
            updated = portfolioCalculationService.applyLiveMFNavs(
              updated,
              mfRes.navMap,
              mfRes.staleSchemes
            );
          }
          return updated;
        });

        const now = new Date();
        setLastPriceFetch(now);
        setPriceStatus('success');
      } catch {
        setPriceStatus('error');
      }
    },
    [setPortfolios, setLastPriceFetch]
  );

  // Background refresh on visibility resume
  const lastRefreshRef = useRef<number>(Date.now());
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastRefreshRef.current >= VISIBILITY_REFRESH_COOLDOWN) {
          lastRefreshRef.current = now;
          onReload().catch(() => {});
          const lastFetched = lastPriceFetchRef.current;
          const staleNow = lastFetched ? now - lastFetched.getTime() > STOCK_PRICE_CACHE_TTL : true;
          if (staleNow) {
            refreshPrices().catch(() => {});
          }
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [onReload, refreshPrices]);

  // ── Automatic 1-hour background refresh ──────────────────────────────────
  // Fires every hour regardless of tab focus: reloads portfolio data from
  // Supabase AND fetches fresh live prices for all holdings.
  const refreshPricesRef = useRef(refreshPrices);
  const onReloadRef = useRef(onReload);
  useEffect(() => { refreshPricesRef.current = refreshPrices; }, [refreshPrices]);
  useEffect(() => { onReloadRef.current = onReload; }, [onReload]);

  useEffect(() => {
    const timer = setInterval(() => {
      onReloadRef.current().catch(() => {});
      refreshPricesRef.current().catch(() => {});
    }, AUTO_REFRESH_INTERVAL);
    return () => clearInterval(timer);
  }, []); // empty deps — timer is stable, refs always hold latest callbacks

  return useMemo(
    () => ({
      priceStatus,
      failedSymbols,
      lastPriceFetch,
      isPriceStale,
      refreshPrices,
    }),
    [priceStatus, failedSymbols, lastPriceFetch, isPriceStale, refreshPrices]
  );
}
