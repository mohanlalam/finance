# 🏛️ System Architecture — Family Portfolio Tracker

**Document Version**: 3.6  
**Architecture Pattern**: Clean Architecture & Domain-Driven Design (DDD) with Strict Dependency Inversion  
**Runtime Environment**: Progressive Web App (Vite 8, React 18.3, TypeScript 5.6, Tailwind CSS 3.4, Supabase PostgreSQL & Edge Functions)  

---

## 1. Clean Architecture & Dependency Inversion

The application enforces strict architectural boundaries and unidirectional dependency flow:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                        UI Presentation Layer                             │
│     (AppShell, AssetTabContent, Modals, Cards, MobileAssetRegistry)     │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ consumes
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     Domain Hooks & State Facades                        │
│   (usePortfolioQuery, usePortfolioMutation, usePortfolioRefresh, etc.)   │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ invokes
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                  Domain Services & Pure Financial Math                  │
│       (portfolioService, portfolioCalculationService, fdCompounding)    │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ depends on
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Repository Contracts / Ports                         │
│           (IPortfolioRepository, IDocumentStorageRepository)            │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ implemented by
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     Infrastructure Implementations                      │
│        (Supabase repositories, SWR, IndexedDB, Web Workers)             │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ interacts with
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      External Services & Databases                      │
│     (PostgreSQL, Supabase Edge Functions, Yahoo Finance, AMFI, MCX)     │
└─────────────────────────────────────────────────────────────────────────┘
```

### Strict Layer Boundary Invariants
1. **`src/shared/` & `src/utils/` (Pure Primitives)**: Zero dependencies on React, Supabase, or DOM APIs. Contains date formatting, mathematical helpers, and base error definitions ([`AppError.ts`](src/shared/errors/AppError.ts)).
2. **`src/domains/`**: Encapsulates business logic, domain models, entity interfaces, and pure financial calculations. Domain calculations have **ZERO** imports from React, Supabase, or browser storage APIs.
3. **`src/infrastructure/`**: Adapters and concrete implementations for data storage, cloud persistence, and third-party APIs.
4. **`src/app/` & UI Layer**: Presentation components consuming domain hooks and dispatching actions. UI components never access Supabase SDK or raw storage directly.

---

## 2. State Management & Fine-Grained Context Split

To eliminate cascading re-renders during high-frequency price ticks or background syncs, [`PortfolioContext.tsx`](src/contexts/PortfolioContext.tsx) divides application state into three isolated contexts:

```text
                           ┌───────────────────────────┐
                           │     PortfolioContext      │
                           └─────────────┬─────────────┘
                                         │
        ┌────────────────────────────────┼────────────────────────────────┐
        ▼                                ▼                                ▼
┌─────────────────────────┐  ┌─────────────────────────┐  ┌─────────────────────────┐
│ PortfolioEntitiesContext│  │ PortfolioStatusContext  │  │  PortfolioActionContext │
├─────────────────────────┤  ├─────────────────────────┤  ├─────────────────────────┤
│ • portfolios data       │  │ • isLoaded / isLoading  │  │ • addHolding / update   │
│ • activeTab selection   │  │ • isRefreshingPrices    │  │ • addFD / update / del  │
│ • netWorthHistory       │  │ • isMutating lock       │  │ • addSIP / addGold      │
│ • visiblePortfolio      │  │ • stale quote flags     │  │ • addInsurance / addDoc │
└─────────────────────────┘  └─────────────────────────┘  └─────────────────────────┘
```

### Context Isolation Rules
- **Write-Only Components** (such as Add/Edit modals) consume `usePortfolioActions()`. They **never** re-render when live market prices update.
- **Read-Only Summaries** consume `usePortfolioEntities()`.
- **Sync Spinners & Liveness Indicators** consume `usePortfolioStatus()`.

---

## 3. Domain Models & Database Schema

The persistent data model is managed via Supabase PostgreSQL, structured to isolate holdings by portfolio while enabling instant cross-family aggregation:

```text
┌─────────────────┐
│   portfolios    │ (id, name, label, created_at)
└────────┬────────┘
         │
         ├───< holdings              (id, portfolio_id, ticker, stock_name, qty, avg_price, cached_ltp, cached_today_pct, purchase_date)
         ├───< fixed_deposits        (id, portfolio_id, bank_name, principal_amount, interest_rate, start_date, maturity_date, maturity_amount, fd_type)
         ├───< rd_accounts           (id, portfolio_id, bank_name, monthly_deposit, interest_rate, start_date, maturity_date, maturity_amount, contributions)
         ├───< sip_accounts          (id, portfolio_id, fund_name, mf_scheme_code, monthly_sip, expected_cagr, units, start_date, next_sip_date, fallback_valuation)
         ├───< gold_holdings         (id, portfolio_id, item_name, weight_grams, purity, purchase_price, current_valuation)
         ├───< real_estate           (id, portfolio_id, property_name, property_type, purchase_price, current_valuation, monthly_rent, location)
         ├───< insurances            (id, portfolio_id, provider, policy_name, insurance_type, sum_assured, premium_amount, renewal_date)
         ├───< documents             (id, portfolio_id, asset_type, asset_id, name, file_path, file_type, expiry_date)
         └───< net_worth_history     (id, snapshot_date, total_net_worth, equity_value, fd_value, rd_value, sip_value, gold_value, real_estate_value)
```

---

## 4. Market Data Hub & Multi-Provider Priority Chain

Market quote lookups are coordinated by [`marketDataService.ts`](src/infrastructure/market-data/marketDataService.ts), which manages background polling, request deduplication, in-memory TTL caching, and graceful offline fallback:

```text
                          Incoming Quote Request
                                    │
                                    ▼
                     ┌─────────────────────────────┐
                     │ 1. Active In-Flight Promise │ ──► Return in-flight request
                     └──────────────┬──────────────┘
                                    │ No active request
                                    ▼
                     ┌─────────────────────────────┐
                     │ 2. In-Memory TTL Cache      │ ──► Return cached quote (< 2 min old)
                     └──────────────┬──────────────┘
                                    │ Cache expired / miss
                                    ▼
                     ┌─────────────────────────────┐
                     │ 3. Live External Provider   │
                     │    • Yahoo Finance (Stocks) │
                     │    • AMFI India (Mutual Fds)│
                     │    • MCX / IBJA (Bullion)   │
                     └──────────────┬──────────────┘
                                    │ Network error / Rate limited
                                    ▼
                     ┌─────────────────────────────┐
                     │ 4. Stale Database Snapshot  │ ──► Return last known good price
                     └─────────────────────────────┘
```

### 4.1 Exchange Day Extremes & Local Development Proxy
- **Exchange-Reported Extrema**: `MarketQuote` captures `dayHigh`, `dayLow`, and `prevClose` directly from Yahoo Finance payload responses, ensuring accurate post-market valuation baselines without relying on fragile client-side session polling.
- **Vite Dev Server Proxy**: Local environment utilizes Vite proxy (`/api/yahoo`) to route Yahoo Finance API requests directly during development, circumventing browser CORS restrictions while mirroring Edge Function behavior.

---

## 5. Zero-Trust Security & Cryptographic Architecture

### 5.1 Server-Side PIN & Session Token Authentication (Fail-Closed)
- Client authenticates with a 4-digit PIN hashed via SHA-256 (`crypto.subtle.digest`) transmitted over the `X-App-Pin` header to obtain an HMAC-SHA256 signed session token (`X-Session-Token`, 24-hour TTL with mandatory numeric `exp` claim validation).
- Supabase Edge Functions (`holdings-crud`, `verify-pin`, `snapshot-net-worth`, `gemini-proxy`) validate either the signed `X-Session-Token` or `X-App-Pin` hash using constant-time byte comparison (`timingSafeEqual`) against `APP_PIN_HASH` (256-bit SHA-256 hex digest).
- **Fail-Closed Guarantee**: If `APP_PIN_HASH` is unset, blank, or malformed (not a 64-char hex digest), the backend returns **HTTP 503 Service Unavailable** immediately.
- **Strict Transport & CSP**: `index.html` enforces a strict Content-Security-Policy (`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, scoped `https://*.supabase.co` frames/images). Production Edge Functions restrict CORS origins explicitly with `Vary: Origin`.
- **Dependency Pinning**: All Supabase Edge Functions strictly pin the immutable release `npm:@supabase/supabase-js@2.49.1`, preventing upstream Deno ESM resolution drift during deployments.

### 5.2 Anti-Brute Force Rate Limiting
- Persistent PostgreSQL dual-tier sliding-window rate limiter (`pin_rate_limits` table) keyed on both composite `IP + Client Device Identifier` and IP-only limits, shared across `verify-pin`, `holdings-crud`, and `gemini-proxy`.
- Allows max 5 failed attempts per 5-minute rolling window before returning **HTTP 429 Too Many Requests**.
- Prevents CGNAT lockout for family members sharing mobile telecom gateways (e.g. Jio/Airtel) while blocking distributed header rotation.

### 5.3 Zero-Trust Client-Side Document Encryption
- Documents uploaded to the Document Vault are encrypted on the user's device prior to network transmission using native Web Crypto (`AES-GCM-256`) and **fail closed** if client-side key derivation is unavailable.
- Keys are derived using `PBKDF2` with 100,000 rounds of SHA-256 based on the master passcode.
- The storage bucket (`investment-documents`) is private (`public = false`) and only accessible via short-lived signed HMAC URLs (minimum 60s TTL, default 300s).

### 5.4 Biometric Hardware Authentication
- WebAuthn integration (`biometrics.ts`) allows 1-second FaceID, TouchID, and Windows Hello platform authentication.
- Cryptographic challenges are stored locally without transmitting biometric credentials across the wire.

---

## 6. Off-Thread Computation & Offline-First Cache

### 6.1 Web Workers & Frame-Drop Telemetry (`xirr.worker.ts`, `xirrClient.ts`)
- Computations requiring heavy numerical solving run inside dedicated Web Workers off the main thread.
- **Main-Thread Telemetry**: When falling back to synchronous execution (non-worker environments or worker timeouts), `calculateXIRRSyncWithTelemetry()` measures duration via `performance.now()`. If computation exceeds the **16.0ms** frame budget (60 FPS), a structured warning is emitted via `logger.warn`.
- `calculateXIRRWithMetrics()` in `xirr.ts` maintains 100% calculation purity with zero side effects.

### 6.2 Offline-First PWA Hydration
1. **Boot**: App hydrates immediately and synchronously from IndexedDB (`idb-keyval`) via [`offlineHydration.ts`](src/infrastructure/cache/offlineHydration.ts), displaying full portfolio metrics in $< 50\text{ms}$ with zero skeleton layout shifts.
2. **Network Phase**: SWR issues a background revalidation to Supabase.
3. **Reconciliation**: State updates seamlessly without clearing existing data.
4. **Offline Outbox**: Mutations executed without an internet connection are written to an IndexedDB outbox and replayed in FIFO order upon network reconnection.

### 6.3 IndexedDB Storage Quota & LRU Eviction Policy (`indexedDbCache.ts`)
- **Storage Budget**: Max **50 MB** (`DEFAULT_MAX_STORAGE_BYTES`) or **100 entries** (`DEFAULT_MAX_CACHE_ENTRIES`).
- **LRU Metadata Table**: Access timestamps and entry sizes are tracked under `_agy_cache_lru_meta_v1`.
- **Protected Keys**: Critical queues (`portfolio_offline_outbox_v1`, `family_portfolios_offline_cache`) are never evicted and LRU metadata updates are serialized cleanly.
- **Telemetry & Self-Healing**: `getCacheStorageMetrics()` exposes live storage footprint diagnostics, and corrupted records are automatically purged (`idb.del`) to prevent JSON parsing boot loops.

### 6.4 Accessible Motion & Dynamic Ergonomics (`MobileBottomNav.tsx`)
- **Reduced-Motion Compliance**: `useReducedMotion()` listens to the `(prefers-reduced-motion: reduce)` system media query. When active, `getTransition()` immediately switches spring-physics and bounce curves to `none`, preventing vestibular motion sickness while preserving structural state updates.
- **Dynamic Focus Management**: Opening the More category bottom sheet traps focus within the dialog; closing or selecting an asset restores keyboard focus directly to the original trigger element.
- **Live Region Telemetry**: Badge counters apply `role="status"` and pluralized accessible strings (`aria-label="${n} notification(s)"`) ensuring screen reader parity without interrupting primary announcements.
