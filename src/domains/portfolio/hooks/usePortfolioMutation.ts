import { useCallback, useEffect, useMemo, useRef } from 'react';
import { portfolioService } from '../../../compositionRoot';
import { portfolioSyncService } from '../services/portfolioSyncService';
import { offlineOutboxService } from '../services/offlineOutboxService';
import {
  applyOptimisticAssetDelete,
  applyOptimisticAssetUpdate,
  applyOptimisticPortfolioDelete,
  applyOptimisticPortfolioRename,
} from '../services/optimisticMutationHelper';
import { AssetPayload, Portfolio } from '../../../types/portfolio';
import { AppApiError } from '../../../utils/apiClient';
import { patchCachedPortfolioData } from '../../../infrastructure/cache/portfolioCache';
import { logger } from '../../../infrastructure/logging/logger';

interface UsePortfolioMutationOptions {
  onReload: () => Promise<void>;
  onAuthExpired?: () => void;
  portfolios?: Portfolio[];
  setPortfolios?: React.Dispatch<React.SetStateAction<Portfolio[]>>;
}

function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (err instanceof AppApiError && (err.code === 'network' || err.code === 'timeout')) {
    return true;
  }
  if (err instanceof TypeError && err.message.toLowerCase().includes('failed to fetch')) {
    return true;
  }
  return false;
}

export function usePortfolioMutation({
  onReload,
  onAuthExpired,
  portfolios,
  setPortfolios,
}: UsePortfolioMutationOptions) {
  const portfoliosRef = useRef(portfolios);
  useEffect(() => {
    portfoliosRef.current = portfolios;
  }, [portfolios]);

  const applyOptimistic = useCallback(
    (transform: (prev: Portfolio[]) => Portfolio[]): Portfolio[] | null => {
      if (!setPortfolios || !portfoliosRef.current) return null;
      const snapshot = portfoliosRef.current;
      const next = transform(snapshot);
      setPortfolios(next);
      void patchCachedPortfolioData(() => next).catch(() => {});
      return snapshot;
    },
    [setPortfolios]
  );

  const rollbackOptimistic = useCallback(
    (snapshot: Portfolio[] | null) => {
      if (snapshot && setPortfolios) {
        setPortfolios(snapshot);
        void patchCachedPortfolioData(() => snapshot).catch(() => {});
      }
    },
    [setPortfolios]
  );
  // Initialize auto-sync listener when network is restored
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => {
      logger.info('[Outbox] Network restored, draining outbox queue...');
      offlineOutboxService.drain(onReload);
    };

    window.addEventListener('online', handleOnline);

    if (navigator.onLine) {
      setTimeout(() => {
        offlineOutboxService.drain(onReload);
      }, 1500);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [onReload]);

  // Active late-settlement reconciliation:
  // If an upstream server write succeeds AFTER a client-side timeout has fired,
  // reload the freshest portfolio data so local state never silently drifts from the database.
  useEffect(() => {
    const cleanup = portfolioSyncService.onLateSettle(async () => {
      try {
        await onReload();
      } catch (err) {
        logger.warn('Failed to reload portfolio after late mutation settlement', { error: String(err) });
      }
    });
    return cleanup;
  }, [onReload]);

  const addPortfolio = useCallback(
    async (name: string, label: string) => {
      try {
        await portfolioService.addPortfolio(name, label);
        await onReload();
      } catch (err) {
        if (err instanceof AppApiError && err.code === 'auth') {
          onAuthExpired?.();
          throw err;
        }
        if (isNetworkError(err)) {
          await offlineOutboxService.enqueue('ADD_PORTFOLIO', { name, label });
          return;
        }
        throw err;
      }
    },
    [onReload, onAuthExpired]
  );

  const renamePortfolio = useCallback(
    async (id: string, newLabel: string) => {
      const snapshot = applyOptimistic((prev) => applyOptimisticPortfolioRename(prev, id, newLabel));
      try {
        await portfolioService.renamePortfolio(id, newLabel);
        await onReload();
      } catch (err) {
        if (err instanceof AppApiError && err.code === 'auth') {
          rollbackOptimistic(snapshot);
          onAuthExpired?.();
          throw err;
        }
        if (isNetworkError(err)) {
          await offlineOutboxService.enqueue('RENAME_PORTFOLIO', { id, newLabel });
          return;
        }
        rollbackOptimistic(snapshot);
        throw err;
      }
    },
    [onReload, onAuthExpired, applyOptimistic, rollbackOptimistic]
  );

  const deletePortfolio = useCallback(
    async (id: string) => {
      const snapshot = applyOptimistic((prev) => applyOptimisticPortfolioDelete(prev, id));
      try {
        await portfolioService.deletePortfolio(id);
        await onReload();
      } catch (err) {
        if (err instanceof AppApiError && err.code === 'auth') {
          rollbackOptimistic(snapshot);
          onAuthExpired?.();
          throw err;
        }
        if (isNetworkError(err)) {
          await offlineOutboxService.enqueue('DELETE_PORTFOLIO', { id });
          return;
        }
        rollbackOptimistic(snapshot);
        throw err;
      }
    },
    [onReload, onAuthExpired, applyOptimistic, rollbackOptimistic]
  );

  const addAsset = useCallback(
    async (
      assetType: string,
      portfolioName: string,
      payload: AssetPayload,
      options: { reload?: boolean } = {}
    ) => {
      try {
        const res = await portfolioService.addAsset(assetType, portfolioName, payload);
        if (options.reload !== false) {
          await onReload();
        }
        return res;
      } catch (err) {
        if (err instanceof AppApiError && err.code === 'auth') {
          onAuthExpired?.();
          throw err;
        }
        if (isNetworkError(err)) {
          await offlineOutboxService.enqueue('ADD_ASSET', { assetType, portfolioName, payload });
          return { id: `offline_${Date.now()}` };
        }
        throw err;
      }
    },
    [onReload, onAuthExpired]
  );

  const updateAsset = useCallback(
    async (assetType: string, id: string, payload: Partial<AssetPayload>) => {
      const snapshot = applyOptimistic((prev) => applyOptimisticAssetUpdate(prev, assetType, id, payload));
      try {
        await portfolioService.updateAsset(assetType, id, payload);
        await onReload();
      } catch (err) {
        if (err instanceof AppApiError && err.code === 'auth') {
          rollbackOptimistic(snapshot);
          onAuthExpired?.();
          throw err;
        }
        if (isNetworkError(err)) {
          await offlineOutboxService.enqueue('UPDATE_ASSET', { assetType, id, payload });
          return;
        }
        rollbackOptimistic(snapshot);
        throw err;
      }
    },
    [onReload, onAuthExpired, applyOptimistic, rollbackOptimistic]
  );

  const deleteAsset = useCallback(
    async (assetType: string, id: string) => {
      const snapshot = applyOptimistic((prev) => applyOptimisticAssetDelete(prev, assetType, id));
      try {
        await portfolioService.deleteAsset(assetType, id);
        await onReload();
      } catch (err) {
        if (err instanceof AppApiError && err.code === 'auth') {
          rollbackOptimistic(snapshot);
          onAuthExpired?.();
          throw err;
        }
        if (isNetworkError(err)) {
          await offlineOutboxService.enqueue('DELETE_ASSET', { assetType, id });
          return;
        }
        rollbackOptimistic(snapshot);
        throw err;
      }
    },
    [onReload, onAuthExpired, applyOptimistic, rollbackOptimistic]
  );

  const triggerNetWorthSnapshot = useCallback(async () => {
    return portfolioService.triggerNetWorthSnapshot();
  }, []);

  return useMemo(
    () => ({
      addPortfolio,
      renamePortfolio,
      deletePortfolio,
      addAsset,
      updateAsset,
      deleteAsset,
      triggerNetWorthSnapshot,
      drainOutbox: offlineOutboxService.drain.bind(offlineOutboxService),
    }),
    [addPortfolio, renamePortfolio, deletePortfolio, addAsset, updateAsset, deleteAsset, triggerNetWorthSnapshot]
  );
}
