import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import useSWR from 'swr';
import { Portfolio } from '../../../types/portfolio';
import { NetWorthSnapshot } from '../calculations/netWorth';
import { sortPortfolios } from '../calculations/portfolioOrdering';
import { portfolioService } from '../../../compositionRoot';
import { swrDefaultConfig } from '../../../infrastructure/cache/swrConfig';
import { isCacheStale } from '../../../infrastructure/cache/portfolioCache';
import { AppApiError } from '../../../utils/apiClient';

export type LoadStatus = 'idle' | 'loading' | 'success' | 'error';

interface UsePortfolioQueryResult {
  portfolios: Portfolio[];
  setPortfolios: React.Dispatch<React.SetStateAction<Portfolio[]>>;
  netWorthHistory: NetWorthSnapshot[];
  setNetWorthHistory: React.Dispatch<React.SetStateAction<NetWorthSnapshot[]>>;
  loadStatus: LoadStatus;
  loadError: string;
  isAuthError: boolean;
  isUsingCachedData: boolean;
  isCacheStale: boolean;
  cacheUpdatedAt: Date | null;
  lastUpdated: Date | null;
  load: () => Promise<void>;
  mutate: () => Promise<void>;
}

export function usePortfolioQuery(onAuthExpired?: () => void): UsePortfolioQueryResult {
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [netWorthHistory, setNetWorthHistory] = useState<NetWorthSnapshot[]>([]);
  const [loadStatus, setLoadStatus] = useState<LoadStatus>('idle');
  const [loadError, setLoadError] = useState<string>('');
  const [isAuthError, setIsAuthError] = useState(false);
  const [isUsingCachedData, setIsUsingCachedData] = useState(false);
  const [isCacheStaleFlag, setIsCacheStaleFlag] = useState(false);
  const [cacheUpdatedAt, setCacheUpdatedAt] = useState<Date | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const hasHydratedRef = useRef(false);

  // 1. Hydrate from IndexedDB cache immediately on mount (enforcing 30-day max TTL)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cached = await portfolioService.getOfflineCachedPortfolios();
        if (active && cached && !hasHydratedRef.current) {
          hasHydratedRef.current = true;
          setPortfolios(sortPortfolios(cached.portfolios));
          setNetWorthHistory(cached.netWorthHistory);
          setIsUsingCachedData(true);
          setIsCacheStaleFlag(isCacheStale(cached.cachedAt));
          setCacheUpdatedAt(new Date(cached.cachedAt));
          setLoadStatus('success');
          try {
            performance.mark('dashboard_hydrated');
            performance.measure('unlock_to_hydrated', 'app_unlocked', 'dashboard_hydrated');
          } catch {
            // ignore missing marks or non-browser runners
          }
        }
      } catch {
        // Cache error, proceed to network fetch
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // 2. Fetch fresh data via SWR
  const fetcher = useCallback(async () => {
    return portfolioService.loadPortfolios();
  }, []);

  const { error, isLoading, mutate: swrMutate } = useSWR('portfolio_data_swr', fetcher, {
    ...swrDefaultConfig,
    onSuccess: (freshData) => {
      hasHydratedRef.current = true;
      setPortfolios(sortPortfolios(freshData.portfolios));
      setNetWorthHistory(freshData.netWorthHistory);
      setIsUsingCachedData(false);
      setIsCacheStaleFlag(false);
      setLoadStatus('success');
      setLoadError('');
      setIsAuthError(false);
      setLastUpdated(new Date());
    },
    onError: (err) => {
      const authFailed = err instanceof AppApiError && err.code === 'auth';
      setIsAuthError(authFailed);
      if (authFailed) {
        onAuthExpired?.();
      }
      setLoadError(err instanceof Error ? err.message : 'Failed to load portfolio');
      // If we don't already have cached data in memory, set status to error
      if (!hasHydratedRef.current && portfoliosLenRef.current === 0) {
        setLoadStatus('error');
      }
    },
  });

  const portfoliosLenRef = useRef(portfolios.length);
  useEffect(() => {
    portfoliosLenRef.current = portfolios.length;
  }, [portfolios.length]);

  const load = useCallback(async () => {
    setLoadStatus('loading');
    try {
      const fresh = await swrMutate();
      if (fresh) {
        setPortfolios(sortPortfolios(fresh.portfolios));
        setNetWorthHistory(fresh.netWorthHistory);
        setIsUsingCachedData(false);
        setIsCacheStaleFlag(false);
        setLoadStatus('success');
        setLastUpdated(new Date());
      }
    } catch (err) {
      if (err instanceof AppApiError && err.code === 'auth') {
        onAuthExpired?.();
      }
      setLoadError(err instanceof Error ? err.message : 'Failed to reload');
      if (portfoliosLenRef.current === 0) {
        setLoadStatus('error');
      }
    }
  }, [swrMutate, onAuthExpired]);

  const resolvedLoadStatus = isLoading && portfolios.length === 0 ? 'loading' : loadStatus;
  const resolvedLoadError = error ? (error instanceof Error ? error.message : String(error)) : loadError;

  return useMemo(() => ({
    portfolios,
    setPortfolios,
    netWorthHistory,
    setNetWorthHistory,
    loadStatus: resolvedLoadStatus,
    loadError: resolvedLoadError,
    isAuthError,
    isUsingCachedData,
    isCacheStale: isCacheStaleFlag,
    cacheUpdatedAt,
    lastUpdated,
    load,
    mutate: load,
  }), [
    portfolios,
    setPortfolios,
    netWorthHistory,
    setNetWorthHistory,
    resolvedLoadStatus,
    resolvedLoadError,
    isAuthError,
    isUsingCachedData,
    isCacheStaleFlag,
    cacheUpdatedAt,
    lastUpdated,
    load,
  ]);
}
