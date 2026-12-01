import { useMemo, useCallback } from 'react';
import { usePortfolioQuery } from './usePortfolioQuery';
import { usePortfolioMutation } from './usePortfolioMutation';
import { usePortfolioRefresh } from './usePortfolioRefresh';
import { usePortfolioSync } from './usePortfolioSync';

interface UsePortfolioStateOptions {
  onAuthExpired?: () => void;
}

export function usePortfolioState({ onAuthExpired }: UsePortfolioStateOptions = {}) {
  const query = usePortfolioQuery(onAuthExpired);
  const mutations = usePortfolioMutation({
    onReload: query.load,
    onAuthExpired,
    portfolios: query.portfolios,
    setPortfolios: query.setPortfolios,
  });
  const refresh = usePortfolioRefresh({
    portfolios: query.portfolios,
    setPortfolios: query.setPortfolios,
    onReload: query.load,
  });
  const sync = usePortfolioSync();

  const queryLoad = query.load;
  const refreshSnapshot = useCallback(async () => {
    await queryLoad();
  }, [queryLoad]);

  return useMemo(
    () => ({
      portfolios: query.portfolios,
      netWorthHistory: query.netWorthHistory,
      loadStatus: query.loadStatus,
      loadError: query.loadError,
      priceStatus: refresh.priceStatus,
      lastUpdated: query.lastUpdated,
      failedSymbols: refresh.failedSymbols,
      isUsingCachedData: query.isUsingCachedData,
      isCacheStale: query.isCacheStale,
      cacheUpdatedAt: query.cacheUpdatedAt,
      isAuthRequired: query.isAuthError,
      isMutating: sync.isMutating,
      isMutatingRef: sync.isMutatingRef,
      lastPriceFetch: refresh.lastPriceFetch,
      isPriceStale: refresh.isPriceStale,
      load: query.load,
      refreshSnapshot,
      refreshPrices: refresh.refreshPrices,
      addPortfolio: mutations.addPortfolio,
      renamePortfolio: mutations.renamePortfolio,
      deletePortfolio: mutations.deletePortfolio,
      addAsset: mutations.addAsset,
      updateAsset: mutations.updateAsset,
      deleteAsset: mutations.deleteAsset,
      triggerNetWorthSnapshot: mutations.triggerNetWorthSnapshot,
    }),
    [query, mutations, refresh, sync, refreshSnapshot]
  );
}
