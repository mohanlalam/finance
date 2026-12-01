// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AMFIMarketDataProvider } from '../../infrastructure/market-data/providers/amfiProvider';
import { clearPriceCache, setCachedQuote } from '../../infrastructure/market-data/marketDataCache';
import {
  applyOptimisticAssetDelete,
  applyOptimisticAssetUpdate,
  applyOptimisticPortfolioDelete,
  applyOptimisticPortfolioRename,
} from '../portfolio/services/optimisticMutationHelper';
import { Portfolio } from '../../types/portfolio';

function makeSamplePortfolio(): Portfolio[] {
  return [
    {
      id: 'p1',
      name: 'rammohan',
      label: 'Rammohan',
      holdings: [
        {
          id: 'h1',
          sno: 1,
          portfolio_id: 'p1',
          stockName: 'TCS',
          ticker: 'TCS',
          yahooSymbol: 'TCS.NS',
          qty: 10,
          avgPrice: 3000,
          ltp: 3500,
          amountInvested: 30000,
          currentValue: 35000,
          unrealizedPnL: 5000,
          pnlPercent: 16.67,
          todayPnLPercent: 1,
        },
      ],
      fixedDeposits: [
        {
          id: 'fd1',
          portfolio_id: 'p1',
          bank_name: 'SBI',
          principal_amount: 50000,
          interest_rate: 7,
          start_date: '2025-01-01',
          maturity_date: '2026-01-01',
          maturity_amount: 53500,
          status: 'active',
        },
      ],
      rdAccounts: [],
      sipAccounts: [],
      goldHoldings: [],
      realEstate: [],
      insurances: [],
      documents: [],
      totalInvested: 80000,
      totalCurrentValue: 85000,
      totalPnL: 5000,
      totalPnLPercent: 6.25,
      stocksValue: 35000,
      fdValue: 50000,
      rdValue: 0,
      sipValue: 0,
      goldValue: 0,
      realEstateValue: 0,
    },
  ];
}

describe('Performance Regression Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('apiClient sends If-None-Match on repeat GETs, serves cached data on 304, and invalidates on POST mutation', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_test');

    let callIndex = 0;
    const seenHeaders: Array<Record<string, string>> = [];
    globalThis.fetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      callIndex++;
      seenHeaders.push((init?.headers as Record<string, string>) || {});

      if (callIndex === 1) {
        return new Response(JSON.stringify({ portfolios: [{ id: 'p1' }] }), {
          status: 200,
          headers: { ETag: '"abc123"' },
        });
      }
      if (callIndex === 2) {
        return new Response(null, {
          status: 304,
          headers: { ETag: '"abc123"' },
        });
      }
      if (callIndex === 3) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ portfolios: [{ id: 'p2' }] }), {
        status: 200,
        headers: { ETag: '"def456"' },
      });
    }) as unknown as typeof fetch;

    const { invokeFunction } = await import('../../utils/apiClient');

    const first = await invokeFunction<{ portfolios: { id: string }[] }>('holdings-crud?action=list');
    expect(first.portfolios[0].id).toBe('p1');

    const second = await invokeFunction<{ portfolios: { id: string }[] }>('holdings-crud?action=list');
    expect(second.portfolios[0].id).toBe('p1');
    expect(seenHeaders[1]['If-None-Match']).toBe('"abc123"');

    // Mutation clears ETag cache so subsequent GET does not send stale If-None-Match
    await invokeFunction('holdings-crud?action=add_portfolio', {
      method: 'POST',
      body: { name: 'test', label: 'Test' },
    });

    const third = await invokeFunction<{ portfolios: { id: string }[] }>('holdings-crud?action=list');
    expect(third.portfolios[0].id).toBe('p2');
    expect(seenHeaders[3]['If-None-Match']).toBeUndefined();
  });

  it('goldPricing coalesces concurrent fetchLiveGoldRates() calls into one upstream fetch', async () => {
    vi.resetModules();
    const mcxMod = await import('../../infrastructure/market-data/providers/mcxProvider');
    const spy = vi.spyOn(mcxMod.mcxGoldDataProvider, 'getGoldSpotRate').mockResolvedValue({
      rate24k: 8200,
      previousClose: 8100,
      changeINR: 100,
      changePercent: 1.23,
      isLive: true,
      source: 'MCX Test',
    });

    const { fetchLiveGoldRates } = await import('../../utils/goldPricing');
    const [a, b, c] = await Promise.all([
      fetchLiveGoldRates(),
      fetchLiveGoldRates(),
      fetchLiveGoldRates(),
    ]);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(a.rate24kPerGram).toBe(8200);
    expect(b.rate24kPerGram).toBe(8200);
    expect(c.rate24kPerGram).toBe(8200);
  });

  it('AMFIMarketDataProvider deduplicates concurrent scheme lookups and caches within TTL', async () => {
    let fetchCount = 0;
    globalThis.fetch = vi.fn(async () => {
      fetchCount++;
      await new Promise((r) => setTimeout(r, 15));
      return new Response(
        JSON.stringify({
          meta: { scheme_name: 'Parag Parikh Flexi Cap' },
          data: [{ nav: '88.45' }],
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const provider = new AMFIMarketDataProvider();
    const [q1, q2] = await Promise.all([provider.getNAV('122639'), provider.getNAV('122639')]);
    expect(fetchCount).toBe(1);
    expect(q1?.nav).toBe(88.45);
    expect(q2?.nav).toBe(88.45);

    const q3 = await provider.getNAV('122639');
    expect(fetchCount).toBe(1);
    expect(q3?.nav).toBe(88.45);

    const batch = await provider.getNAVsBatch(['122639', ' 122639 ']);
    expect(fetchCount).toBe(1);
    expect(batch.get('122639')?.schemeName).toBe('Parag Parikh Flexi Cap');
  });

  it('optimisticMutationHelper updates and deletes immutably while preserving snapshot for rollback', () => {
    const initial = makeSamplePortfolio();

    const updated = applyOptimisticAssetUpdate(initial, 'stock', 'h1', { qty: 20, amountInvested: 60000 });
    expect(updated[0].stocksValue).toBe(70000);
    expect(initial[0].stocksValue).toBe(35000); // Original snapshot intact for rollback

    const afterDelete = applyOptimisticAssetDelete(updated, 'fd', 'fd1');
    expect(afterDelete[0].fixedDeposits).toHaveLength(0);
    expect(afterDelete[0].fdValue).toBe(0);

    const renamed = applyOptimisticPortfolioRename(afterDelete, 'p1', 'Ram');
    expect(renamed[0].label).toBe('Ram');

    const dropped = applyOptimisticPortfolioDelete(renamed, 'p1');
    expect(dropped).toHaveLength(0);
  });

  it('patchCachedPortfolioData updates portfolios offline while preserving netWorthHistory and cachedAt', async () => {
    const cacheMod = await import('../../infrastructure/cache/portfolioCache');
    const initial = makeSamplePortfolio();
    const history = [{
      id: 'nw1',
      snapshot_date: '2026-11-30',
      total_value: 85000,
      stocks_value: 35000,
      fd_value: 50000,
      gold_value: 0,
      real_estate_value: 0,
    }];

    await cacheMod.setCachedPortfolioData(initial, history);
    const before = await cacheMod.getCachedPortfolioData();
    expect(before?.netWorthHistory).toHaveLength(1);

    const updated = applyOptimisticPortfolioRename(initial, 'p1', 'Ram Updated');
    await cacheMod.patchCachedPortfolioData(updated);

    const after = await cacheMod.getCachedPortfolioData();
    expect(after?.portfolios[0].label).toBe('Ram Updated');
    expect(after?.netWorthHistory).toHaveLength(1);
    expect(after?.cachedAt).toBe(before?.cachedAt);

    await cacheMod.invalidatePortfolioCache();
  });

  it('AMFIMarketDataProvider falls back to stale marketDataCache when live AMFI fetch fails', async () => {
    clearPriceCache();
    setCachedQuote('AMFI:119551', 102.34, 0);

    globalThis.fetch = vi.fn(async () => new Response(null, { status: 503 })) as unknown as typeof fetch;

    const provider = new AMFIMarketDataProvider();
    const q = await provider.getNAV('119551');
    expect(q?.nav).toBe(102.34);
  });
});
