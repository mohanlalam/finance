# 💼 Family Portfolio Tracker — GEMINI.md (Project Architecture & Rules)

_Last updated: 2026-12-01 — Architecture v3.7 (Performance Optimization: Edge Auth Fast-Path, ETag/304, Self-Hosted Font, Chunk Splitting & Optimistic Writes)_

> 📚 **Authoritative Documentation Suite (In One Place - Project Root)**:
> 1. **[`PRD.md`](PRD.md)** — Product Requirements Document (Vision, Personas, Functional Specs, AI Engine, NFRs)
> 2. **[`Architecture.md`](Architecture.md)** — System Architecture & Technical Specs (Clean Architecture, Repositories, Caching, Threat Model)
> 3. **[`Design.md`](Design.md)** — Single Authoritative Source for Design Tokens, Visual Guidelines & Mobile Design Contract
> 4. **[`rules.md`](rules.md)** — Engineering Standards, Coding Guidelines & "Do Not Regress" Rules
> 5. **[`task.md`](task.md)** — Project Roadmap, Active Tasks & 46-Screen Visual QA Checklist
> 6. **[`memory.md`](memory.md)** — Architectural Decision Records (ADRs) & Engineering Lessons Learned

> ⚠️ **Design Token Rule**: [`Design.md`](Design.md) (and `src/index.css`) is the single authoritative source of truth for all visual tokens. Never introduce a new color hex, corner radius, shadow, or typography token in code or docs without first declaring it in `Design.md §2` and `src/index.css`.

---

## 🏛️ Clean Architecture & Dependency Direction

The codebase follows strict Dependency Inversion and Domain-Driven design boundaries:

```text
UI Layer (Components / Views / Cards / Modals)
  ↓
Domain Hooks & Controllers (usePortfolioQuery, usePortfolioMutation, usePortfolioRefresh, usePortfolioSync)
  ↓
Domain Services & Calculations (portfolioService, portfolioCalculationService, Pure Financial Math)
  ↓
Repository Interfaces (IPortfolioRepository)
  ↓
Infrastructure Implementations (Supabase, SWR, IndexedDB, Web Workers, Market Data Providers)
  ↓
External APIs & Databases (PostgreSQL, Supabase Functions, Yahoo Finance, AMFI, MCX Bullion)
```

### Strict Boundary Rules
1. **`src/shared/` & `src/utils/` (Pure Primitives)**: Common utilities, pure financial helpers ([`mathUtils.ts`](src/utils/mathUtils.ts), [`dateUtils.ts`](src/utils/dateUtils.ts)), error hierarchy ([`AppError.ts`](src/shared/errors/AppError.ts)), constants, and design primitives. Pure calculation helpers have ZERO dependencies on React, Supabase, or DOM APIs.
2. **`src/domains/`**: Business entities, pure financial calculations, repository contracts, and domain services. Pure calculation functions have zero dependencies on React, Supabase, IndexedDB, or DOM APIs.
3. **`src/infrastructure/`**: Concrete implementations of repository interfaces (Supabase, IndexedDB offline cache, SWR, Web Workers, Market Data providers).
4. **`src/app/` / UI**: Presentation layer consuming domain state through domain hooks and triggering actions via domain services.

---

## 📁 Key File Structures & Domains

### 1. State Management, Domain Services & Shared Custom Hooks
* **[src/contexts/PortfolioContext.tsx](src/contexts/PortfolioContext.tsx)**
  * Fine-grained Context split: `PortfolioEntitiesContext` (portfolios, active tabs, net worth history), `PortfolioStatusContext` (load/price statuses, cached timestamps, staleness flags, mutation lock), and `PortfolioActionContext` (CRUD action triggers).
  * Exposes `usePortfolioEntities()`, `usePortfolioStatus()`, `usePortfolioState()`, and `usePortfolioActions()` hooks separately to prevent form modals and write-only components from re-rendering during data/price ticks.
* **Domain Hooks (`src/domains/portfolio/hooks/`)**:
  * **[usePortfolioQuery.ts](src/domains/portfolio/hooks/usePortfolioQuery.ts)**: SWR data loading + instant IndexedDB cache hydration.
  * **[usePortfolioMutation.ts](src/domains/portfolio/hooks/usePortfolioMutation.ts)**: Serialized CRUD mutations with automatic cache invalidation and error propagation.
  * **[usePortfolioRefresh.ts](src/domains/portfolio/hooks/usePortfolioRefresh.ts)**: Live quote polling and document `visibilitychange` resume triggers.
  * **[usePortfolioSync.ts](src/domains/portfolio/hooks/usePortfolioSync.ts)**: Reactive React state subscriber hook reading mutex mutation state.
  * **[usePortfolioState.ts](src/domains/portfolio/hooks/usePortfolioState.ts)**: Composite domain hook uniting query, mutation, refresh, and sync.
  * **[usePortfolioData.ts](src/hooks/usePortfolioData.ts)**: Backward-compatible facade delegating directly to `usePortfolioState.ts`.
* **Domain Services (`src/domains/portfolio/services/`)**:
  * **[portfolioService.ts](src/domains/portfolio/services/portfolioService.ts)**: Handles high-level portfolio lifecycle, repository interactions, and offline cache synchronization.
  * **[portfolioCalculationService.ts](src/domains/portfolio/services/portfolioCalculationService.ts)**: Memoized recalculation of asset totals, live equity price updates, and AMFI mutual fund NAV ticks.
  * **[portfolioSyncService.ts](src/domains/portfolio/services/portfolioSyncService.ts)**: Serialized mutation queue mutex preventing concurrency collisions during rapid user inputs.
* **Shared Interactive Hooks**:
  * **[useIsMobile.ts](src/hooks/useIsMobile.ts)**: Centralized reactive hook for mobile viewport checking (`window.matchMedia('(max-width: 767px)')`). Prevents layout thrashing by eliminating repeated `window.innerWidth` reads across components.
  * **[useAssetModal.ts](src/hooks/useAssetModal.ts)**: Generic reusable hook encapsulating modal visibility, editing item state (`editingItem`), delete confirmation target (`confirmDeleteItem`), and auto-open quick-add triggers.
  * **[useAssetFilterSort.ts](src/hooks/useAssetFilterSort.ts)**: Standardized client-side filtering and multi-field sorting hook for asset registries.
  * **[useModalState.ts](src/hooks/useModalState.ts)**: Custom hook encapsulating modal visibility state (`quickAddTarget`, `showAddModal`, `showAddFamily`, `renameTarget`, `deleteTarget`, etc.) and computing `isAnyModalOpen` to control floating action buttons.
  * **[useLongPress.ts](src/hooks/useLongPress.ts)**, **[useSwipeNavigation.ts](src/hooks/useSwipeNavigation.ts)**, **[usePullToRefresh.ts](src/hooks/usePullToRefresh.ts)**: Mobile gesture and tactile interaction suite.
  * **[familyMemberConfig.tsx](src/utils/familyMemberConfig.tsx)**: Centralized configuration provider mapping family members (`Rammohan`, `Padmavathi`, `Sai Laxmi`) to canonical avatar icons, high-contrast badge colors, and background theme tokens across all registry views.

---

### 2. Infrastructure & Repository Layer

* **Repository Interfaces (`src/domains/portfolio/repositories/`)**:
  * **[IPortfolioRepository.ts](src/domains/portfolio/repositories/IPortfolioRepository.ts)**: Port contract for family portfolios, all multi-asset categories (Stocks, FDs, RDs, SIPs, Gold, Real Estate, Insurances, Documents), and net worth history persistence.
* **Supabase Repositories (`src/infrastructure/supabase/repositories/`)**:
  * **[SupabasePortfolioRepository.ts](src/infrastructure/supabase/repositories/SupabasePortfolioRepository.ts)**: Implements `IPortfolioRepository` for complete family portfolio data retrieval and CRUD mutations via Edge Functions.
* **Cache Infrastructure (`src/infrastructure/cache/`)**:
  * **[indexedDbCache.ts](src/infrastructure/cache/indexedDbCache.ts)**: Safe IndexedDB wrapper (`idb-keyval`) with memory fallback for non-browser/test environments.
  * **[portfolioCache.ts](src/infrastructure/cache/portfolioCache.ts)**: Offline portfolio payload cache persistence and cache invalidation.
  * **[swrConfig.ts](src/infrastructure/cache/swrConfig.ts)**: Global SWR deduplication and retry configurations.
* **Market Data Infrastructure (`src/infrastructure/market-data/`)**:
  * **[marketDataService.ts](src/infrastructure/market-data/marketDataService.ts)**: Unified facade coordinating multi-provider quote lookups, in-flight deduplication, caching, and fallback resolution.
  * **[providers/yahooProvider.ts](src/infrastructure/market-data/providers/yahooProvider.ts)**: Yahoo Finance equity quote fetcher via Edge Function with persistent `pin_rate_limits` brute-force protection.
  * **[providers/amfiProvider.ts](src/infrastructure/market-data/providers/amfiProvider.ts)**: AMFI India mutual fund daily NAV fetcher.
  * **[providers/mcxProvider.ts](src/infrastructure/market-data/providers/mcxProvider.ts)**: Real-time MCX & IBJA bullion spot rate provider.
  * **[marketDataCache.ts](src/infrastructure/market-data/marketDataCache.ts)**: High-speed TTL in-memory market quote cache.
  * **Market Quote Fallback Priority Chain**:
    ```text
    1. Active Live Request (Yahoo / AMFI / MCX)
       ↓ (if in-flight request exists, reuse Promise)
    2. In-Memory TTL Cache (marketDataCache.ts — 2 min TTL)
       ↓ (if network fails / rate limited)
    3. Last-Known Stale Quote / Snapshot from Database/IndexedDB
    ```
* **Workers & Storage**:
  * **[documentCrypto.ts](src/utils/documentCrypto.ts)**: Zero-Trust Client-Side Document Encryption module using native W3C Web Crypto (`AES-GCM-256` + `PBKDF2` with 100,000 rounds of SHA-256). Encrypts binary payloads on the client device prior to storage transmission; decrypts in-memory on demand with zero cloud API keys required.
  * **[supabaseStorage.ts](src/utils/supabaseStorage.ts)** & **[SupabaseDocumentStorageRepository.ts](src/infrastructure/supabase/repositories/SupabaseDocumentStorageRepository.ts)**: Supabase Document Storage with client-side path traversal protection, PIN-authenticated signed URL generation (private bucket, 60s minimum TTL, 300s default), server-side UUID path randomization with client-reconciled upload path persistence, resilient multi-directory fallback resolution with automated database self-healing (`get_document_url`), and inline in-browser secure tab previewer (rendering images with download controls and PDFs in full-viewport iframes, preventing Chromium top-frame blob URL navigation restrictions). Clickable document attachment badges (`📎 {count} Doc(s)`) with tactile loading indicators and error toasts across all holding cards (Insurance, Gold, Real Estate, FD, RD, SIP, Document Vault).
  * **[logger.ts](src/infrastructure/logging/logger.ts)**: Lightweight logger with automated regex-based redaction of sensitive credentials (PINs, API keys, tokens, auth headers).

---

### 3. Pure Calculation Modules

All core financial calculations are pure functions with zero UI, React, or database dependencies:

* **Portfolio Calculations (`src/domains/portfolio/calculations/`)**:
  * **[portfolioTotals.ts](src/domains/portfolio/calculations/portfolioTotals.ts)**: Single-pass financial portfolio totals aggregation (Stocks + FDs + RDs + SIPs) and Method-B intraday delta calculations, with standalone Gold and Real Estate properties.
  * **[allocation.ts](src/domains/portfolio/calculations/allocation.ts)**: Asset class distribution and percentage breakdowns for visual widgets.
  * **[netWorth.ts](src/domains/portfolio/calculations/netWorth.ts)**: Snapshot formatting and financial net worth timeline aggregations.
* **Performance Calculations (`src/domains/performance/calculations/`)**:
  * **[xirr.ts](src/domains/performance/calculations/xirr.ts)**: Pure Newton-Raphson XIRR solver with TypedArray cash flows and bisection fallback.
  * **[cagr.ts](src/domains/performance/calculations/cagr.ts)**: Period-bounded Compound Annual Growth Rate calculator.
  * **[returns.ts](src/domains/performance/calculations/returns.ts)**: Weighted-age portfolio annualized returns and cash flow extraction.
  * **[benchmark.ts](src/domains/performance/calculations/benchmark.ts)**: Nifty 50, Nifty 500, and S&P 500 reference returns.
* **Taxation Calculations (`src/domains/taxation/calculations/`)**:
  * **[taxHarvesting.ts](src/domains/taxation/calculations/taxHarvesting.ts)**: Real-time tax loss harvesting opportunity finder distinguishing equity STCG (20%) / LTCG (12.5% over ₹1.25L) from slab-rate debt and gold bullion assets.
  * **[capitalGains.ts](src/domains/taxation/calculations/capitalGains.ts)**: Indian Income Tax FY24-25 capital gains calculations.
  * **[financialYear.ts](src/domains/taxation/calculations/financialYear.ts)**: Indian fiscal year (Apr 1 - Mar 31) date classification.
* **Asset Specific Calculations (`src/domains/assets/`)**:
  * **[fdCompounding.ts](src/domains/assets/fd/calculations/fdCompounding.ts)**: Half-yearly / quarterly compound interest maturity solver.
  * **[rdCompounding.ts](src/domains/assets/rd/calculations/rdCompounding.ts)**: Indian Banking standard quarterly compounding RD valuation.
  * **[sipValuation.ts](src/domains/assets/sip/calculations/sipValuation.ts)**: Live AMFI NAV scheme price multiplication and accrued valuations.
  * **[goldValuation.ts](src/domains/assets/gold/calculations/goldValuation.ts)**: Bullion weight × 24K spot rate × hallmark purity multiplier (24K, 22K/916, 18K/750, 14K/585).

---

### 4. Supporting Domains (AI, Smart Import, Backup/Restore)

* **AI Assistant Domain (`src/domains/ai/`)**:
  * **[assistantEngine.ts](src/domains/ai/assistant/assistantEngine.ts)** & **[index.ts](src/domains/ai/index.ts)**: Deterministic client-side NLP assistant engine parsing and evaluating 17 financial intents (`NET_WORTH`, `PERFORMERS`, `MATURITY_TIMELINE`, `ALLOCATION_SPLIT`, `SPECIFIC_GOLD`, `SPECIFIC_MUTUAL_FUNDS`, `SPECIFIC_STOCKS`, `SPECIFIC_FDS`, `INSURANCE_REMINDERS`, `FAMILY_BREAKDOWN`, `NEXT_SIP_DATE`, `EMERGENCY_FUND`, `RENTAL_YIELD`, `EXPIRED_DOCUMENTS`, `COMPREHENSIVE_SEARCH`, `UNKNOWN`, `HELP`) with matched asset badges and zero hallucinated numbers.
  * **[wealthStrategistEngine.ts](src/domains/ai/assistant/wealthStrategistEngine.ts)**: Multi-Agent Conversational Wealth Strategist decomposing compound multi-clause financial reasoning queries into deterministic pure math domain tool calls (`findTaxHarvestingOpportunities`, `checkInsuranceCommitments`, `auditFixedDepositLock`, `cashFlowDeltaSolver`) with verified executive advisory reports and interactive simulation action chips.
* **Smart Import & Family Vault Agent Domain (`src/domains/smart-import/`)**:
  * **[entityDisambiguationService.ts](src/domains/smart-import/services/entityDisambiguationService.ts)**: Cross-Asset Entity Disambiguation automatically pre-sorting documents into Rammohan, Padmavathi, or Sai Laxmi registries based on PAN patterns, folios, and name hints.
  * **[evidenceHeatmapService.ts](src/domains/smart-import/services/evidenceHeatmapService.ts)**: Visual Hallucination Safeguard computing confidence ratings, exact source text snippets, and document coordinates for parsed financial figures.
  * **[imageEnhancer.ts](src/utils/imageEnhancer.ts)**: In-browser HTML5 Canvas auto-contrast normalization, luminance histogram stretching, and text sharpness kernel pre-processing for mobile camera receipts.
  * **[BatchQuarantineReview.tsx](src/components/smart-import/BatchQuarantineReview.tsx)**: Batch multi-statement synthesis quarantine review staging UI supporting parallel multi-document drops and 1-click batch approvals.
* **Backup & Restore Domain (`src/domains/portfolio/backup/`)**:
  * **[backupSchema.ts](src/domains/portfolio/backup/backupSchema.ts)** & **[backupValidator.ts](src/domains/portfolio/backup/backupValidator.ts)**: Schema-enforcing backup and restore diagnostic engine with envelope validation and collision detection.

---

### 5. App Shell, Security Gate & Navigation Router
* **[App.tsx](src/App.tsx)**: Lightweight entry gate. Renders `PinLockScreen` from a clean, provider-free chunk. Once unlocked, dynamically imports and mounts `MainApp` using `React.lazy`. Prefetches `MainApp` during device idle time.
* **[MainApp.tsx](src/MainApp.tsx)**: Hosts context providers (`ThemeProvider`, `PrivacyContext`, `ToastProvider`, `PortfolioProvider`), Router structure, and dashboard load gates. Sets default route to `/:family/home`.
* **[AppShell.tsx](src/layouts/AppShell.tsx)**: Core responsive layout manager combining `DesktopSidebar` with main content area, idle prefetching, and segmented mobile views (*"📊 Summary & Assets"* vs *"📈 Charts & AI"*).
  * **Home Page Isolation (`activeAsset === 'home'`)**: Displays strictly the 4 core overview blocks: Summary Cards, Wealth Mosaic (asset class totals), Portfolio Insights, and the Bento 2.0 Asymmetric Dashboard Widget Grid (70/30 Hero split: Net Worth Timeline [8 cols] / Asset Allocation Donut [4 cols], followed by 50/50 Row 2: Member Returns Bar Chart [6 cols] / AI Portfolio Assistant [6 cols]). Holding tables and shortcuts are excluded from Home for clean high-level visibility.
  * **Asset Category Isolation (`activeAsset !== 'home'`)**: Clicking any asset in the sidebar (Stocks, FDs, RDs, SIPs, Gold, Real Estate, Insurance, Documents, Tax) isolates that category view and renders it starting cleanly from the top of the page.
  * **Family Overview Navigation**: Clicking "Family Overview" in the sidebar or the "Portfolio Tracker" brand logo in the header cleanly and atomically routes to `#/all/home`.
* **[PinLockScreen.tsx](src/components/PinLockScreen.tsx)** & **[biometrics.ts](src/utils/biometrics.ts)**: Aurora gradient passcode screen with 1-second FaceID / TouchID / Windows Hello platform unlocking and 4-digit PIN fallback with brute-force rate limiting.

---

### 6. Registry Component Routing & Modular Views
* **[AssetTabContent.tsx](src/components/AssetTabContent.tsx)**: Orchestrator component rendering the active asset registry view with dynamic lazy loading (`React.lazy` and `React.Suspense`) for ALL registry views and tables (`FixedDepositView`, `RDView`, `SIPView`, `GoldHoldingView`, `RealEstateView`, `InsuranceView`, `DocumentVaultView`, `TaxHarvestingView`, `PortfolioTable`). Aggregates all family assets into a single unified top banner view per asset class rather than repeating banners per member.
* **Unified Single-Banner Architecture (All 7 Asset Classes)**:
  * **Row 1**: Category identity, title, `Combined` badge, subtitle, and primary aggregate badges (with live spot calibration for Bullion).
  * **Row 2**: High-density 4-to-5 summary metrics ribbon matching Stocks & FD formatting.
  * **Row 3**: 3-column interactive Family Members Breakdown cards (`grid-cols-3`) with 1-click filtering for Rammohan, Padmavathi, and Sai Laxmi.
  * **Holdings Registry**: Rendered cleanly below the banner grouped by family member with dedicated section headers.
* **Modular Domain Components**:
  * **[AssetRegistryContainer.tsx](src/components/ui/AssetRegistryContainer.tsx)**: Standardized shell for asset registry headers, add buttons, and loading fallbacks.
  * **[DocumentAttachmentField.tsx](src/components/ui/DocumentAttachmentField.tsx)**: Document uploader supporting taxonomy tags (`fd_advice`, `policy_schedule`, `title_deed`, `tax_receipt`, `invoice`, `gold_hallmark`, `account_statement`, `general`) with 10MB bounds.
  * **[ExportPanel.tsx](src/components/ExportPanel.tsx)**: Unified export/import orchestrator delegating to modular sub-components: **[ExportDropdown.tsx](src/components/export/ExportDropdown.tsx)** (CSV/JSON/PDF download actions), **[BackupRestoreModal.tsx](src/components/export/BackupRestoreModal.tsx)** (schema-validated full database restore engine with PIN authorization), and **[CSVImportModal.tsx](src/components/export/CSVImportModal.tsx)** (broker & CAS statement parser).
  * **[GoldHoldingView.tsx](src/components/gold/GoldHoldingView.tsx)**, **[GoldHoldingCard.tsx](src/components/gold/GoldHoldingCard.tsx)**, and **[GoldFormModal.tsx](src/components/gold/GoldFormModal.tsx)**.
  * **[RealEstateView.tsx](src/components/realestate/RealEstateView.tsx)**, **[RealEstateCard.tsx](src/components/realestate/RealEstateCard.tsx)**, and **[RealEstateFormModal.tsx](src/components/realestate/RealEstateFormModal.tsx)**.
  * **[InsuranceView.tsx](src/components/insurance/InsuranceView.tsx)**, **[InsurancePolicyCard.tsx](src/components/insurance/InsurancePolicyCard.tsx)**, and **[InsuranceFormModal.tsx](src/components/insurance/InsuranceFormModal.tsx)**.
  * **[FixedDepositView.tsx](src/components/FixedDepositView.tsx)**, **[DepositDetailsCard.tsx](src/components/fd/DepositDetailsCard.tsx)**, and **[FDFormModal.tsx](src/components/fd/FDFormModal.tsx)**.
  * **[RDView.tsx](src/components/rd/RDView.tsx)**, **[RDAccountCard.tsx](src/components/rd/RDAccountCard.tsx)**, and **[RDFormModal.tsx](src/components/rd/RDFormModal.tsx)**.
  * **[SIPView.tsx](src/components/sip/SIPView.tsx)**, **[SIPAccountCard.tsx](src/components/sip/SIPAccountCard.tsx)**, and **[SIPFormModal.tsx](src/components/sip/SIPFormModal.tsx)**.
  * **[DocumentVaultView.tsx](src/components/documents/DocumentVaultView.tsx)** and **[TaxHarvestingView.tsx](src/components/tax/TaxHarvestingView.tsx)**.

---

### 7. Testing Strategy
* **Test Conventions & Locations**:
  * Unit and pure calculation tests: located under `src/domains/__tests__/` (e.g., `portfolioTotals.test.ts`, `taxHarvesting.test.ts`, `goldValuation.test.ts`, `backupValidator.test.ts`, `wealthStrategist.test.ts`, `entityDisambiguationService.test.ts`, `evidenceHeatmapService.test.ts`, `authSecurity.test.ts`).
  * Component & formatter tests: located under `src/utils/__tests__/` and `src/hooks/__tests__/` (e.g. `imageEnhancer.test.ts`, `auth.test.ts`).
* **Mocking & Environment Isolation**:
  * Browser storage (`indexedDB`, `localStorage`, `Notification`) and Web Worker APIs are wrapped in memory fallbacks and environment guards so tests execute cleanly in standard Node/JSDOM runners without mock leaks.
* **Verification Pipeline**:
  * `npm run verify` orchestrates lint (`eslint .`), strict TypeScript checking (`tsc --noEmit`), and Vite bundle building (`vite build`).
  * `npm test` (`vitest run`) executes the complete test suite across 58 test files and 363 unit/integration test cases (100% passing).

---

### 8. Error Handling & Observability
* **Standardized Error Hierarchy (`src/shared/errors/AppError.ts`)**:
  * `AppError`: Base application error with `code`, `severity` (`info`, `warning`, `error`, `critical`), and user-facing message mapping.
  * `ValidationError`: Emitted when form inputs, payloads, or asset IDs fail schema constraints.
  * `RepositoryError`: Emitted on database or network transport failures.
  * `SyncError`: Emitted during concurrency mutex collisions or broker sync discrepancies.
  * `MarketDataError`: Emitted when quote providers fail, automatically triggering fallback cache resolution.
  * `AuthenticationError`: Emitted when PIN or session challenges fail.
* **User-Facing Error Resolution**:
  * Handled uniformly via `toUserErrorMessage(error)`, mapping technical stack traces into friendly, actionable notifications.
* **UI Error Surfacing (Three-Tier Layered Architecture)**:
  * **Root Shell Barrier** ([`ErrorBoundary.tsx`](src/components/ErrorBoundary.tsx)): Outermost fail-safe mounted in `src/main.tsx` catching early DOM mounting / initialization failures before context hydration.
  * **Authenticated App Barrier** ([`AppErrorBoundary.tsx`](src/components/AppErrorBoundary.tsx)): Catches full-page application crashes inside `src/MainApp.tsx` with friendly retry actions and state recovery.
  * **Isolated Widget Barrier** ([`SectionErrorBoundary.tsx`](src/components/SectionErrorBoundary.tsx)): Localized boundary isolating registry and widget crashes so an error in one card/tab never crashes sibling components.
  * **Transient Mutation & Network Alerts**: Dispatched non-blockingly via [ToastContext.tsx](src/contexts/ToastContext.tsx).
* **Observability & Logging (`src/infrastructure/logging/logger.ts`)**:
  * Structured logging with level filtering (`debug`, `info`, `warn`, `error`).
  * Automatic redaction of sensitive credentials (PINs, tokens, auth headers, secret keys).

---

## ⚡ Performance Optimizations & Web Workers

1. **Sub-Millisecond Aggregation (< 1ms)**: `portfolioBenchmark.test.ts` validates multi-portfolio aggregation for 1,000+ assets in ~0.2ms and 10,000 assets in ~0.7ms (well within the 16.6ms 60 FPS frame budget).
2. **Instant PWA Zero-Skeleton Hydration**: Initial render hydrates synchronously from IndexedDB offline cache (`offlineHydration.test.ts`) before any network request occurs, eliminating layout shifts.
3. **Mobile Offscreen Containment (`content-visibility: auto`)**: Un-virtualized holding cards (`.mobile-asset-card`) apply `content-visibility: auto; contain-intrinsic-size: 0 100px; contain: layout style;` to skip layout and style computation until scrolled into the viewport, while virtualized tables bypass intrinsic sizing via `isVirtualized` to prevent layout shifts.
4. **Zero-Latency Touch & GPU Layer Promotion**: Global `touch-action: manipulation` eliminates the 300ms mobile tap delay. Fixed bars (`.mobile-status-bar`) and the Liquid Glass tab bar promote to GPU compositor layers (`transform: translateZ(0); will-change: transform`).
5. **Idle Chunk Pre-warming**: `requestIdleCallback` pre-warms the top 4 heaviest asset view chunks (`PortfolioTable`, `FixedDepositView`, `SIPView`, `GoldHoldingView`) during device idle time for zero-skeleton tab switching.
6. **Off-Thread Worker Infrastructure (`xirr.worker.ts`)**: Background Web Worker infrastructure prepared for off-main-thread async Newton-Raphson cash flow calculations (`calculateXIRRAsync`) during bulk batch workloads > 10,000 cash flows; synchronous calculation is used by default for sub-millisecond execution (< 0.2ms for typical family portfolios).
7. **Render Memoization & Virtualization**: Registry tables utilize `react-window` virtualization and `React.memo` with strict equality comparators on card components.
8. **PWA Auto-Update**: Workbox instant takeover (`skipWaiting: true`, `clientsClaim: true`) and document `visibilitychange` update listeners.

---

## 🎨 Clean Data-First Design System Architecture (Antigravity Aesthetic)

> **Single Source of Truth**: All design tokens, canonical hex values, typography scales, and accessibility requirements are authoritatively governed by [`Design.md`](Design.md) (specifically `Design.md §2` and `Design.md §4`) and implemented via CSS custom properties in `src/index.css` alongside Tailwind CSS utility classes.

* **Hybrid Styling Stack**: Tailwind CSS utility framework (`tailwind.config.js`) mapped to semantic CSS custom variables (`var(--surface)`, `var(--border-subtle)`, etc.) declared in `src/index.css`.
* **Cosmic Canvas**: Deep `#040711` obsidian background with multi-point atmospheric ambient radial nebula meshes (cyan `#06b6d4`, violet `#a855f7`, emerald `#10b981`) in dark mode, and `#f8fafc` crystalline prism canvas in light mode.
* **Translucent Glassmorphic Surfaces (`.apple-card`, `.antigravity-card`)**: Solid/frosted surfaces (`var(--surface)`), 1px crisp luminous specular borders (`var(--border-subtle)`), and weightless ambient levitation shadows (`var(--shadow-card)`).
* **Cyber-Zen Wide-Tracked Typography & Glowing Accents**: Wide-tracked micro labels (`tracking-wider`/`tracking-widest`), glowing profit green (`.neon-glow-positive`), loss rose (`.neon-glow-negative`), and gold amber (`.neon-glow-gold`).
* **Liquid Glass Inspired Bottom Navigation** ([`MobileBottomNav.tsx`](src/components/MobileBottomNav.tsx)): Floating translucent frosted tab bar (`blur(30px) saturate(1.65)`, `max-width: 420px`, `68px` inner tab row height, `var(--radius-pill)` curvature) matching Apple's HIG tab bar guidance. Selection is expressed through filled glyphs inside a `24px`-radius frosted capsule wrapping icon and label (`60px` height) with asset-colored accents. Features scroll-aware minimization (hides on scroll-down, restores on scroll-up or page top via `WeakMap`) and a frosted-glass More drawer (`maxHeight: 88vh`) with single-column categorized asset tiles.
* **Accessibility & Measurement Standards**: Enforces WCAG 2.1 contrast ratios (4.5:1 text, 3.0:1 UI) per `Design.md §2`.

---

## 💾 Database Schema & Table Mappings

> *Note: Dedicated tabular mapping is maintained intentionally for high-density architectural scannability.*

| Asset Tab / UI Mode | Supabase PostgreSQL Table | Core Compounding / Valuation Rule |
| :--- | :--- | :--- |
| **Fixed Deposit (FD)** | `fixed_deposits` | Half-yearly compounding (FD interest rates) + Indian Bank Presets |
| **Recurring Deposit (RD)** | `rd_accounts` | Quarterly compounding + Contribution dates array |
| **SIP Mutual Fund (SIP)** | `sip_accounts` | Live AMFI NAV scheme price multiplication & Presets |
| **Gold Holding** | `gold_holdings` | Gram weight × purchase/live MCX gold rate × Hallmark multiplier |
| **Real Estate** | `real_estate` | Current valuation + rental income yield |
| **Insurance** | `insurances` | Sum assured + premium renewal warning tracking |
| **Document Vault** | `documents` | Expiry tracking + asset reference linking |
| **Net Worth Snapshot** | `net_worth_history` | Historical daily total and asset-class breakdown |
| **Market Cache** | `market_price_cache` | 2-minute cached Yahoo Finance stock quotes |

---

## 🤖 Workflow Orchestration Rules

1. **Plan Node Default**: Enter plan mode for non-trivial tasks (3+ steps or architectural decisions).
2. **Subagent Strategy**: Offload research and parallel analysis to subagents.
3. **Self-Improvement Loop**: Update [`tasks/lessons.md`](tasks/lessons.md) after any user correction and review at session start.
4. **Verification Before Done**: Run `npm run verify` (`eslint`, `typecheck`, `build`) and `vitest run` before completing tasks.
5. **Demand Elegance**: Avoid hacky fixes; ensure clean boundary adherence and type safety.
6. **User PIN Authentication Protocol**: Whenever accessing or testing the project in Chrome / browser where the PIN lock screen is encountered, NEVER attempt automated, scripted, or placeholder PIN entry. Always pause and ask the USER to enter the PIN directly. Once the user enters the PIN and confirms, proceed with the remaining task.
7. **Screenshot Refresh & Purge Protocol**: Whenever asked to capture or update any screenshot (single view or complete project suite): ALWAYS remove the old version(s) first from the target directories (`screenshots/web/`, `screenshots/mobile/`). Maintain identical dimensions and 2x Retina accuracy (Desktop: 1920×1080 @ 2x, Mobile: 390×844 @ 2x, fullPage: true) across both Light and Dark modes.

---

## 📜 Architecture Changelog

| Date | Version | Key Changes & Milestones |
| :--- | :--- | :--- |
| **2026-12-01** | `v3.7` | **Performance Optimization Suite**: (1) Moved HMAC `X-Session-Token` validation ahead of DB `pin_rate_limits` queries in `holdings-crud`, `gemini-proxy`, & `market-data` (zero DB auth roundtrips on valid session tokens), added migration-verified column projections on `portfolios`/`holdings`/`documents`/`net_worth_history`, `O(1)` `Map` price + AMFI NAV merge, bounded `net_worth_history`, `Server-Timing`, and `ETag`/`304 Not Modified`; (2) Self-hosted `public/fonts/inter-var-latin.woff2` eliminating external Google Fonts CSS blocking; (3) Added click-time dynamic `import()`s in `PortfolioAssistant`, `ExportPanel`, and `ExportDropdown`, and fixed `vite.config.ts` `manualChunks` isolating `vendor-react` (`139.9 kB`) cleanly away from lazy features; (4) Added in-flight deduplication + TTL/stale/server `market_price_cache` AMFI caching (`amfiProvider.ts`, `marketDataService.ts`, `usePortfolioRefresh.ts`, `goldPricing.ts`), optimistic state + IndexedDB cache patching with rollback (`optimisticMutationHelper.ts`, `portfolioCache.ts`), `performance.mark`/`measure` telemetry, and `performanceRegressions.test.ts` (`58 test files / 363 tests`). |
| **2026-12-01** | `v3.6` | **Full Codebase Security, Concurrency, Math & Infrastructure Audit**: (1) Fixed `OfflineOutboxService.drain()` outer mutex deadlock, serialized IDB queue/LRU writes, and added `activeToken` timeout ownership in `PortfolioSyncService`; (2) Aligned XIRR/weighted-age cash flows with financial-only assets, fixed Newton-Raphson `-0.98` clamp fallback, initialized empty gold snapshot staleness properly, fixed RD Jan 31→Feb 28 tenure off-by-one, and guarded `todayPnL` + numeric coercions; (3) Hardened client security (HTML escaping in `pdfReport.ts` & `openSecureDocument`, CSV formula neutralization in `csvCell`, fail-closed document encryption & biometric fallback checks, session clear on lock) and Edge Functions (session `exp` check, `'all'` & unknown `asset_type` guards, 10MB/MIME upload checks, dual-tier `pin_rate_limits` + Gemini model allowlist, strict CSP, Vite proxy path allowlist & TLS verification); (4) Polished UI modal state/blur/privacy/accessibility, removed dead `Sparkline`/`DashboardWidgets`/`capture_all_screenshots.mjs`, aligned `Architecture.md` + `SKILL.md` + `e2e/smoke.spec.ts`, and added `auditRegressions.test.ts` (`57 test files / 357 tests`). |
| **2026-12-01** | `v3.5` | **UI Design Audit Remediation & Documentation Sync**: (1) Eliminated all uncompiled Tailwind v4 utilities (`shadow-xs`, `backdrop-blur-xs`, `w-12.5`, `border-slate-850`) across 40+ components for strict Tailwind v3 (`^3.4.1`) compilation; (2) Refactored all 7 mobile asset registries from nested interactive `<div role="button">` + `<button>` to WCAG 4.1.2-compliant sibling `<button type="button">` rows with `44px+` touch targets; (3) Wired all 3 `Harvest` CTAs in `TaxHarvestingView.tsx` to an interactive FY25-26 trade-plan `<Modal>` with clipboard copy; (4) Purged remaining raw UI emojis and symbol characters (`✎`, `✨`, `⚠️`, `💼`, `⏳`, `🛡️`, etc.) in favor of `AppIcons.tsx` SVGs; (5) Changed `PieChart.tsx` breakpoint to `lg:flex-col 2xl:flex-row` to prevent desktop donut legend truncation, tokenized inline chart/card colors via `src/index.css`, migrated screen shells to `min-h-[100dvh]`, and synchronized root `.md` documentation (`56 test files / 350 tests`). |
| **2026-11-18** | `v3.4` | **Exchange Quote Plumbing, Dev Proxy & Mobile Hero De-densification**: (1) Extended `MarketQuote` and Yahoo Finance provider with official exchange day extremes (`dayHigh`, `dayLow`, `prevClose`) for accurate post-market calculation; (2) Added Vite dev server proxy for Yahoo Finance query endpoints to streamline local development; (3) Streamlined `MobileHomeSummary.tsx` by removing experimental intraday peak clutter to uphold the strict 2-metric secondary cap; (4) Configured ESLint to permit underscore-prefixed intentionally unused arguments (`_arg`); (5) Verified 56 test files / 350 tests passing (100%). |
| **2026-11-02** | `v3.3` | **Mobile Navigation Hardening, Reduced-Motion Compliance & Test Suite Expansion**: (1) Upgraded `MobileBottomNav.tsx` with `useReducedMotion()` hook and `getTransition()` helpers respecting `prefers-reduced-motion` media queries across all tab buttons and drawer sheet animations; (2) Hardened accessibility with ARIA roles (`role="status"`, `aria-label`), keyboard navigation, and robust focus trapping/restoration on drawer open/close; (3) Expanded test coverage with 43 comprehensive unit tests in `MobileBottomNav.test.tsx`; (4) Verified 56 test files / 350 tests passing (100%). |
| **2026-10-25** | `v3.2` | **System Architecture Hardening & Automated Audit Hygiene**: (1) Implemented IndexedDB 50MB storage budget & LRU cache eviction policy with protected outbox and cache keys (`indexedDbCache.ts`, `lruCache.test.ts`); (2) Pinned `@supabase/supabase-js@2.49.1` across all 6 Supabase Edge Functions; (3) Added Web Worker & main-thread XIRR frame-drop telemetry alerting on calculations exceeding 16.0ms; (4) Resolved mobile screenshot FAB occlusion and suppressed stale price warning banners during automated Playwright captures; (5) Enabled multi-line title wrapping for long bullion item names on mobile cards; (6) Verified 56 test files / 314 tests passing (100%). |
| **2026-09-27** | `v3.1` | **High-Agency Frontend Design Taste & Bento 2.0 Dashboard Architecture**: (1) Upgraded Home dashboard overview to Bento 2.0 asymmetric 12-column grid — 70/30 Hero row (`lg:col-span-8` Net Worth Timeline / `lg:col-span-4` Asset Allocation Donut) + 50/50 Row 2 (`lg:col-span-6` Member Returns / `lg:col-span-6` AI Assistant); (2) Adapted Donut visualizer with dynamic responsive flex wrapping (`lg:flex-col xl:flex-row`); (3) Liquid glass specular inner refraction highlights (`inset 0 1px 0 rgba(255, 255, 255, 0.08)`) across `.apple-card`, `.antigravity-card`, `.hero-networth-card`, and `AppBadge`; (4) Live intraday market movement indicator beacon on Today's Return; (5) Integrated High-Agency Frontend Design Skill (`.agents/skills/front-end-design/SKILL.md`) with zero-dependency SVG icon invariants; (6) Verified 55 test files / 309 tests passing (100%). |
| **2026-09-15** | `v3.0` | **WhatsApp iOS 27 Liquid Glass Mobile Navigation Redesign**: (1) Redesigned `MobileBottomNav.tsx` from solid-backdrop to full iOS 27 Liquid Glass — tab bar uses `backdrop-filter: blur(28px) saturate(1.8)` at 76% surface opacity with an ultra-thin 0.5px border; (2) Replaced flat active-tab highlight with a springy pill indicator using `cubic-bezier(0.34, 1.56, 0.64, 1)` spring physics (`scale 0.5→1`) and `1.1×` icon scale-up on active; (3) Replaced `Menu` hamburger with `LayoutGrid` icon that rotates `45°` on open; (4) More drawer upgraded to a two-phase animated frosted bottom sheet (`blur(34px) saturate(1.8)`, iOS-native `cubic-bezier(0.32, 0.72, 0, 1)` spring) with frosted `rgba(0,0,0,0.44)` + `blur(10px)` backdrop; (5) Each More-drawer category now has a unique accent color (cyan, amber, green, purple, orange, red) with colored icon squares that fill solid with a glow shadow when active. |
| **2026-09-04** | `v2.9` | **Security Hardening, Concurrency Testing & Design Token Parity**: (1) Constant-time byte comparison (`timingSafeEqual`) across all 4 Edge Functions (`verify-pin`, `holdings-crud`, `gemini-proxy`, `market-data`); (2) Server-side enforced UUID path randomization on storage uploads; (3) Resolved layout shift conflict between `content-visibility: auto` and `react-window` virtualization (`isVirtualized` prop); (4) Aligned FD day count compounding with Indian Banking 365.0-day convention; (5) Added `PortfolioSyncService` concurrency mutex unit test suite covering timeouts and queue unblocking; (6) Verified 51 test files / 271 tests passing (100%). |
| **2026-09-03** | `v2.8` | **Unified Single-Banner Asset Architecture & Ultra-Compact Mobile Layout**: (1) Unified all 7 asset classes (`Gold`, `Fixed Deposits`, `Recurring Deposits`, `Mutual Funds & SIPs`, `Real Estate`, `Insurance`, `Document Vault`) with exactly ONE single top family banner and member-grouped holdings list below; (2) Standardized `familyMemberConfig.tsx` for consistent avatar icons, color badges, and themes for Rammohan, Padmavathi, and Sai Laxmi; (3) Added canonical Tola weight ($1\text{ tola} = 11.6638\text{ g}$) as the 5th summary metric for Gold Holdings; (4) Compacted mobile layouts with a side-by-side 3-column member breakdown (`grid-cols-3 gap-1`), 2x2 metric ribbons (`p-1.5`), and balanced 50/50 top badges (`flex-1 sm:flex-initial`), saving ~65% vertical screen space; (5) Verified 45 test files / 241 tests passing (100%). |
| **2026-09-02** | `v2.7` | **Comprehensive Security, Mathematical & Clean Architecture Hardening**: (1) Purged `VITE_APP_PIN` from build pipelines and client-side fallbacks; (2) Corrected XIRR bisection fallback convergence bracketing; (3) Added 999 & 995 bullion purity multipliers; (4) Stabilized `PortfolioActionContext` memoization barrier across price ticks; (5) Removed orphaned proxy files and debug scripts; (6) Fortified privacy logger with financial identifier regexes and recursive array traversal; (7) Verified 43 test files / 232 tests passing (100%). |
| **2026-09-01** | `v2.6` | **Mobile UX, Security & Real-Time Valuation Hardening**: (1) Upgraded Quick Add Asset menu to a native bottom sheet modal docked cleanly at the bottom edge with backdrop blur and drag handle; (2) Added real-time auto-computation of Gold Market Valuation on weight & purity changes with two-way Buy Rate / gram ↔ Total Cost calculator; (3) Hardened PIN authentication with request dedupe cache isolation (`skipCache: true`, `X-App-Pin` header keying) and added `VITE_APP_PIN` to CI/CD build steps; (4) Added 20s hard timeout and automatic queue reset to `portfolioSyncService` to prevent mutex deadlocks; (5) Verified 40 test files / 222 tests passing (100%). |
| **2026-09-01** | `v2.5` | Family Net Worth & Asset Valuation Decoupling: Decoupled Gold and Real Estate from Family Net Worth totals (now strictly computing from financial & deposit holdings: Stocks + FDs + RDs + SIPs) with standalone Total Investment and Live Valuation as of date metrics on their dedicated asset pages; added Edge Function CI/CD auto-deploy with `--project-ref` and graceful secret handling; verified 40 test files / 222 tests passing (100%). |
| **2026-08-31** | `v2.4` | Mobile UI, Drawer & Navigation Hardening: Removed `startViewTransition` snapshot ghosting for instant crisp tab transitions, upgraded More Drawer to 100% solid opacity (`bg-[var(--surface-solid)]`) with body scroll locking and FAB z-index isolation, added global CSS date input constraints, fixed sort presets left clipping, verified 35 test files / 194 tests passing (100%). |
| **2026-08-30** | `v2.3` | Antigravity Cyber-Zen Redesign & Polish: Implemented weightless suspension, cosmic ambient nebula canvas, translucent glassmorphism (`backdrop-blur-2xl`), glowing neon financial indicators, floating mobile bottom dock, fixed button height & whitespace wrapping consistency, verified 33 test files / 188 tests passing (100%). |
| **2026-08-29** | `v2.2` | Core Pillars & Benchmarking: Implemented Smart AI Import Quarantine & Review side-by-side workflow, added Indian Banking & AMFI MF scheme autocomplete presets, stress-benchmarked 1,000+ assets in <1ms, hardened PWA offline cache zero-skeleton hydration, added Mathematical Invariant test suite, verified 33 test files / 188 tests passing (100%). |
| **2026-08-25** | `v2.0` | Clean Architecture refactor: modularized `usePortfolioData.ts`, extracted pure calculation modules, introduced domain repository port contracts, added multi-provider market data service, standardized `AppError` hierarchy, and enhanced test suites. |
| **2026-08-22** | `v1.5` | Fail-closed Edge Function security hardening, strict storage path allowlists, full-phase audit protocols. |
| **2026-08-21** | `v1.4` | PWA background lifecycle update listeners and WebAuthn credential persistence safeguards. |
| **2026-08-17** | `v1.3` | Mobile bottom sheet detail drawers, responsive chart height scaling, and design system unification with `UI.md`. |


