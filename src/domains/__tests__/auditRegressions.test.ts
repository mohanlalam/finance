// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { OfflineOutboxService } from '../portfolio/services/offlineOutboxService';
import { PortfolioSyncService, portfolioSyncService } from '../portfolio/services/portfolioSyncService';
import type { PortfolioService } from '../portfolio/services/portfolioService';
import { calculateWeightedAge, getPortfolioCashFlows } from '../performance/calculations/returns';
import { calculateXIRR } from '../performance/calculations/xirr';
import { generatePDFReport } from '../../utils/pdfReport';
import { csvCell } from '../portfolio/export/exportSerializers';
import { Portfolio } from '../../types/portfolio';

function makeMockPortfolio(): Portfolio {
  return {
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
        amountInvested: 30000,
        ltp: 3500,
        todayPnLPercent: 1,
        currentValue: 35000,
        unrealizedPnL: 5000,
        pnlPercent: 16.67,
        weekLow52: undefined,
        weekHigh52: undefined,
        purchase_date: '2024-01-15',
      },
    ],
    fixedDeposits: [],
    rdAccounts: [],
    sipAccounts: [],
    goldHoldings: [
      {
        id: 'g1',
        portfolio_id: 'p1',
        item_name: '24K Coin',
        purity: '24K',
        weight_grams: 10,
        purchase_price: 60000,
        current_valuation: 90000,
        purchase_date: '2020-01-01',
      },
    ],
    realEstate: [
      {
        id: 're1',
        portfolio_id: 'p1',
        property_name: 'Plot',
        property_type: 'plot',
        purchase_price: 1000000,
        current_valuation: 1500000,
        purchase_date: '2019-01-01',
        monthly_rent: 0,
      },
    ],
    insurances: [],
    documents: [],
    totalInvested: 30000,
    totalCurrentValue: 35000,
    totalPnL: 5000,
    totalPnLPercent: 16.67,
    stocksValue: 35000,
    fdValue: 0,
    rdValue: 0,
    sipValue: 0,
    goldValue: 90000,
    realEstateValue: 1500000,
  };
}

describe('Audit Regression Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    portfolioSyncService.reset();
    vi.restoreAllMocks();
  });

  it('OfflineOutboxService.drain() does not deadlock when service methods acquire portfolioSyncService mutex', async () => {
    const mockService = {
      addAsset: vi.fn(async () => {
        return portfolioSyncService.runMutation(async () => 'ok');
      }),
    } as unknown as PortfolioService;

    const outbox = new OfflineOutboxService(mockService);
    await outbox.enqueue('ADD_ASSET', {
      assetType: 'fd',
      portfolioName: 'rammohan',
      payload: { bank_name: 'SBI', principal_amount: 50000 },
    });

    const result = await outbox.drain();
    expect(result).toEqual({ synced: 1, failed: 0 });
    expect(await outbox.getPendingCount()).toBe(0);
    expect(mockService.addAsset).toHaveBeenCalledTimes(1);
  });

  it('PortfolioSyncService preserves isMutating ownership when an earlier timed-out mutation settles late', async () => {
    const sync = new PortfolioSyncService();
    let resolveFirst!: (val: string) => void;
    const firstPromise = sync.runMutation(
      () => new Promise<string>((resolve) => { resolveFirst = resolve; }),
      15
    );

    await expect(firstPromise).rejects.toThrow('Mutation timed out');

    let resolveSecond!: (val: string) => void;
    const secondPromise = sync.runMutation(
      () => new Promise<string>((resolve) => { resolveSecond = resolve; }),
      5000
    );

    // Second mutation is now active
    await Promise.resolve();
    expect(sync.getIsMutating()).toBe(true);

    // Late resolution of first mutation must NOT clear isMutating while second is active
    resolveFirst('late');
    await Promise.resolve();
    await Promise.resolve();
    expect(sync.getIsMutating()).toBe(true);

    resolveSecond('done');
    await expect(secondPromise).resolves.toBe('done');
    expect(sync.getIsMutating()).toBe(false);
  });

  it('calculateWeightedAge and getPortfolioCashFlows exclude standalone Gold & Real Estate assets', () => {
    const portfolio = makeMockPortfolio();
    const flows = getPortfolioCashFlows(portfolio);
    const totalOutflow = flows
      .filter((f) => f.amount < 0)
      .reduce((sum, f) => sum + Math.abs(f.amount), 0);

    expect(totalOutflow).toBe(30000);
    const age = calculateWeightedAge(portfolio);
    expect(age).toBeGreaterThan(0);
    expect(age).toBeLessThan(5); // Would be ~6+ years if 2019 real estate were included
  });

  it('calculateXIRR falls back to bisection cleanly on steep losses hitting Newton-Raphson clamp', () => {
    const xirr = calculateXIRR([
      { date: '2024-01-01', amount: -10000 },
      { date: '2025-01-01', amount: 500 }, // -95% annual loss
    ]);
    expect(xirr).toBeCloseTo(-0.95, 1);
  });

  it('goldPricing initializes fallback snapshot with empty lastFetchedAt so initial live fetch executes', async () => {
    vi.resetModules();
    const goldMod = await import('../../utils/goldPricing');
    const snap = goldMod.getStoredGoldSnapshot();
    expect(snap.isLive).toBe(false);
    expect(snap.lastFetchedAt).toBe('');
    expect(goldMod.isGoldRateStale()).toBe(true);
  });

  it('generatePDFReport HTML-escapes untrusted label, stockName, and notes fields', () => {
    const portfolio = makeMockPortfolio();
    portfolio.label = '<script>alert("xss")</script>';
    portfolio.holdings[0].stockName = 'Acme <img src=x onerror=alert(1)>';

    const html = generatePDFReport([portfolio], '<svg onload=alert(2)>');
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<svg onload');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('csvCell neutralizes formula injection prefixes and quotes commas properly', () => {
    expect(csvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(csvCell('=1+2')).toBe("'=1+2");
    expect(csvCell('+1+2')).toBe(`'+1+2`);
    expect(csvCell('-100')).toBe(`'-100`);
    expect(csvCell('@SUM(A1:A2)')).toBe(`'@SUM(A1:A2)`);
    expect(csvCell('\t=1')).toBe(`'\t=1`);
    expect(csvCell('a, "b"')).toBe('"a, ""b"""');
    expect(csvCell(12345)).toBe('12345');
  });
});
