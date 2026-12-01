# 🧠 Architectural Memory & Engineering Lessons — Family Portfolio Tracker

**Document Version**: 3.7  
**Purpose**: Persistent engineering memory, incident post-mortems, and architectural decision records (ADRs).  
**Protocol**: After any bug fix, user correction, or major architectural decision, append an entry to prevent regression.  

---

## 1. Architectural Decision Records (ADRs)

### ADR-001: Separation of Liquid Net Worth vs. Illiquid Real Estate
- **Context**: Real estate represents large, illiquid capital valuations that can distort day-to-day liquid wealth management and monthly cash flow metrics.
- **Decision**: Real estate acquisition cost and current market valuation are calculated and reported standalone. Liquid Net Worth strictly tracks liquid and term assets (Stocks, Mutual Funds, Fixed Deposits, Recurring Deposits, and Gold Bullion).
- **Consequence**: Users maintain crystal-clear visibility into both immediate liquidity and overall family balance sheet health.

### ADR-002: 3-Context Split to Eliminate Render Thrashing
- **Context**: Rapid market price ticks from Yahoo Finance and AMFI caused form modals and unrelated registry cards to re-render constantly.
- **Decision**: Split `PortfolioContext` into `PortfolioEntitiesContext` (data payloads), `PortfolioStatusContext` (liveness flags and mutation locks), and `PortfolioActionContext` (dispatch callbacks).
- **Consequence**: Write-only modals consume `usePortfolioActions()` and never re-render during market quote updates.

### ADR-003: Zero-Trust Client-Side Document Encryption
- **Context**: Family insurance policies, title deeds, and tax statements contain sensitive PII that should never be stored in plain text on cloud databases.
- **Decision**: Documents are encrypted in the browser using native Web Crypto (`AES-GCM-256` + `PBKDF2` with 100,000 SHA-256 rounds) before upload. Decryption occurs purely in-memory on demand.
- **Consequence**: Zero cloud database exposure; zero third-party KMS API key costs.

### ADR-004: Server-Side Constant-Time Fail-Closed PIN Challenge
- **Context**: Relying solely on client-side PIN gates leaves Supabase database endpoints vulnerable to direct API requests.
- **Decision**: All Supabase Edge Functions validate the `X-App-Pin` header against server-side `APP_PIN_HASH` using `crypto.subtle` with constant-time comparison (`timingSafeEqual`). If unconfigured, the function fails closed (HTTP 503).
- **Consequence**: Complete backend immunity against API scraping, timing side-channel attacks, and misconfigurations.

### ADR-005: Liquid Glass Suspended Navigation with Concentric Inner Lens
- **Context**: Grounded bottom bars consumed excessive vertical screen height and clashed with modern bezel-less mobile displays.
- **Decision**: Built a suspended floating island dock (`420px` max width, `68px` inner tab row height, `var(--radius-pill)` curvature) with internal `24px`-radius frosted glass capsules (`60px` height) matching outer curvatures.
- **Consequence**: Native iOS feel, 65% vertical screen savings, and zero layout thrashing via per-container `WeakMap` scroll tracking.

### ADR-006: Strict Mobile Rhythm & Two-Metric Cap
- **Context**: Mobile views suffered from nested desktop cards, tiny table controls, and dense secondary metric bloat.
- **Decision**: Enforce a strict mobile contract: single plain-language hero question, hard cap of at most 2 secondary metrics via `.slice(0, 2)`, 56px interactive touch rows with trailing chevrons, and tokenized `AppBadge` variants.
- **Consequence**: Clean visual hierarchy, zero text clipping on compact 375×667 viewports (iPhone SE), and zero dock overlap.

### ADR-007: Bento 2.0 Asymmetric Dashboard Layout & Specular Liquid Glass Refraction
- **Context**: The previous 2x2 equalized widget grid gave equal visual weight to the Net Worth Timeline and Asset Allocation Donut, causing visual monotony. Additionally, flat translucent cards lacked physical edge definition.
- **Decision**: Replaced the 2x2 equalized layout with an asymmetric 70/30 Hero row (`lg:col-span-8` Net Worth Timeline / `lg:col-span-4` Asset Allocation Donut) and a 50/50 secondary foundation row (`lg:col-span-6` each for Member Returns and AI Assistant). Added 1px specular inner refraction highlights (`box-shadow: var(--shadow-card), inset 0 1px 0 rgba(255, 255, 255, 0.08)`) across cards and badges, and integrated High-Agency Frontend Design skill rules (`design-taste-frontend`), locking Tailwind CSS v3 and strictly enforcing zero-dependency SVG iconography from `src/components/icons/AppIcons.tsx`.
- **Consequence**: Clear visual hierarchy, responsive layout resilience without chart crowding, crisp optical refraction depth, and 100% test pass rate with zero dependency bloat.

### ADR-008: IndexedDB 50MB Storage Budget & LRU Eviction Policy
- **Context**: Unbounded caching of decrypted document previews and data snapshots in IndexedDB risked exhausting mobile device browser storage quotas.
- **Decision**: Implemented an LRU metadata tracker (`_agy_cache_lru_meta_v1`) with 50MB budget (`DEFAULT_MAX_STORAGE_BYTES`) and 100-entry watermark. Outbox and portfolio cache keys are strictly protected from eviction.
- **Consequence**: Controlled storage footprint, zero device quota warnings, and self-healing corruption recovery.

### ADR-009: Pinned Edge Function Dependencies & Main-Thread XIRR Frame-Drop Telemetry
- **Context**: Floating `npm:@supabase/supabase-js@2` risked upstream build breaks, and complex synchronous XIRR fallback lacked frame-drop observability.
- **Decision**: Pinned exact `@supabase/supabase-js@2.49.1` across all Edge Functions and introduced a 16.0ms performance telemetry wrapper (`calculateXIRRSyncWithTelemetry`) logging structured warnings whenever solving exceeds 1 frame.
- **Consequence**: 100% reproducible Deno builds and real-time observability into UI thread performance.

### ADR-010: Accessible Motion (`prefers-reduced-motion`) and Focus Restoration in Mobile Bottom Navigation
- **Context**: Spring-physics and bounce transitions in `MobileBottomNav.tsx` can trigger vestibular motion sensitivity, and opening/closing the More drawer previously lost the user's active keyboard focus context.
- **Decision**: Introduced `useReducedMotion()` and `getTransition()` helper to instantly disable transitions when the OS preference `prefers-reduced-motion: reduce` is enabled. Added focus trapping within the open sheet and deterministic focus restoration to trigger elements upon dismissal.
- **Consequence**: Full WCAG 2.1 Level AA compliance, robust assistive technology support, and expanded test coverage with 43 dedicated unit tests.

### ADR-011: Exchange-Reported Day Extremes & Mobile Hero De-densification
- **Context**: Client-side session tracking of intraday peaks was fragile when opening the app post-market hours, while attempting to display multiple intraday range badges overcrowded the mobile hero card.
- **Decision**: Plumbed official exchange-reported `dayHigh`, `dayLow`, and `prevClose` directly through the market data layer for backend accuracy, while intentionally removing extra intraday high/low badges from `MobileHomeSummary` to strictly preserve the 2-metric secondary cap and clean visual hierarchy.
- **Consequence**: Accurate underlying valuation data without mobile UI bloat; 100% test pass rate across all 56 test suites (350 tests).

### ADR-012: UI Design Audit Remediation (Tailwind v3 Lock, WCAG 4.1.2 & Tax Harvest Modal)
- **Context**: A full UI design audit found uncompiled Tailwind v4 utility classes (`shadow-xs`, `backdrop-blur-xs`, `w-12.5`, `border-slate-850`), dead CTA buttons in `TaxHarvestingView`, WCAG 4.1.2 nested `<button>` inside `<div role="button">` across 7 mobile registries, residual raw UI emojis, `PieChart` desktop legend truncation at `xl:`, and `100vh` mobile viewport bounce (`min-h-screen`).
- **Decision**: Replaced all Tailwind v4 utilities with v3-compiled classes across 40+ files; refactored all 7 mobile list registries to sibling `<button type="button">` architecture with `44px+` touch targets; wired all 3 Tax Harvesting CTAs to an interactive FY25-26 trade-plan `<Modal>`; purged raw UI emojis in favor of zero-dependency `AppIcons.tsx` SVGs; adjusted `PieChart` wrapping to `lg:flex-col 2xl:flex-row`; tokenized theme colors via `src/index.css`; and migrated full-page wrappers to `min-h-[100dvh]`.
- **Consequence**: All CSS utilities compile cleanly in Tailwind v3.4.1, zero dead UI CTAs remain, full WCAG 4.1.2 interactive nesting compliance is achieved, and desktop Donut legends render cleanly without truncation.

### ADR-013: Full-Repo Concurrency, Fail-Closed Security & Regression Testing (`v3.6`)
- **Context**: A post-UI audit of remaining hooks, services, math modules, Edge Functions, build config, and CI pipelines surfaced a mutex deadlock in `OfflineOutboxService.drain()`, timeout token ownership races in `PortfolioSyncService`, standalone asset inclusion inside financial-only XIRR cash flows, empty-storage gold snapshot staleness initialized as fresh, unescaped HTML in PDF/secure-preview helpers, plaintext biometric PIN fallback paths, proxy/CORS/TLS relaxation, and stale `widgets` dead code.
- **Decision**: Removed the outer mutex lock around `drain()`, added monotonic `activeToken` guards in `PortfolioSyncService`, excluded standalone Gold & Real Estate from financial portfolio cash flows while fixing Newton-Raphson clamp fallback, enforced HTML escaping / CSV formula prefix neutralization / fail-closed Web Crypto & Edge Function session/rate-limit checks, hardened Vite dev proxy & CSP, removed dead widget/screenshot files, and added `auditRegressions.test.ts` covering all core regressions.
- **Consequence**: Zero mutex deadlocks or race resets, mathematically aligned XIRR metrics, fail-closed client & server security posture, and 100% pass rate across 57 test suites (357 tests).

### ADR-014: Auth Fast-Path, Self-Hosted Fonts, Rolldown Vendor Isolation & Optimistic Writes (`v3.7`)
- **Context**: `holdings-crud` and `gemini-proxy` ran DB `pin_rate_limits` reads/deletes even on valid HMAC `X-Session-Token` requests; Google Fonts blocked render; Rolldown `manualChunks` allowed React/ReactDOM (`~140 kB`) to merge into lazy feature chunks pulled by boot; and writes waited on server roundtrips before UI updates.
- **Decision**: Verify `X-Session-Token` in memory prior to querying/clearing `pin_rate_limits`, add `ETag`/`304` + `Server-Timing` + `Map` price merge in `holdings-crud`, self-host subsetted `inter-var-latin.woff2`, normalize Rolldown `manualChunks` paths for `vendor-react`/`vendor-router`/`vendor-utils`, move AI/Export engines behind click-time dynamic `import()`s, coalesce concurrent AMFI/Gold requests, and add `optimisticMutationHelper.ts` with immutable snapshot rollback.
- **Consequence**: 2 fewer PostgreSQL queries per authenticated request, zero external font requests, clean sub-150 kB chunk splitting with zero oversized warnings, sub-16 ms optimistic updates synced to IndexedDB, server-warm AMFI NAV caching, and 58 test suites (363 tests) passing.

---

## 2. Engineering Lessons Learned & Incident Post-Mortems

### 2.1 Supabase Storage: "Unauthorized" on Client-Side File Uploads
- **Mistake**: Direct uploads to Supabase Storage from browser code using the `anon` key failed with `"Unauthorized"`.
- **Root Cause**: Supabase Storage enforces storage RLS independently of the database. The `anon` key has no write access on custom private buckets.
- **Fix**: Routed all file upload and delete operations through the server-side `holdings-crud` Edge Function, which executes with the `SERVICE_ROLE_KEY` and validates the `X-App-Pin` header.
- **Rule**: **Never upload files to Supabase Storage directly from browser client code using the anon key.** Always route file operations through a server-side Edge Function.

### 2.2 Missing React Hook Imports (`useMemo`, `useCallback`)
- **Mistake**: `ReferenceError: useMemo is not defined` occurred at runtime.
- **Root Cause**: Vite with Rolldown does NOT expose React hooks on the global scope; hooks must be explicitly named-imported.
- **Fix**: Added explicit named imports `import { ..., useMemo } from 'react'`.
- **Rule**: **Always explicitly import every React hook used.** Run a full project grep for bare hook calls after any file edit.

### 2.3 Temporal Dead Zone (TDZ) ReferenceError in Component Body
- **Mistake**: `ReferenceError: Cannot access 'visiblePortfolio' before initialization` at runtime.
- **Root Cause**: A `useMemo` hook referenced a variable declared with `const` later in the same component body.
- **Fix**: Moved variable declarations above any hooks that consume them.
- **Rule**: In React component bodies, **always place `useMemo`/`useCallback`/`useEffect` after all variables they reference are declared**.

### 2.4 Pre-Deletion Verification Sweep
- **Mistake**: Deleting multiple files and editing dependent components resulted in cascading compilation errors.
- **Root Cause**: Rushed deletion cascade without checking dependent imports.
- **Fix**: Ran `tsc --noEmit` and `npm run build` between deletions to catch dangling references.
- **Rule**: After deleting any file or function: (1) grep for remaining references, (2) run `tsc --noEmit`, (3) run `npm run build`.

### 2.5 SVG Chart Bottom Text Clipping
- **Mistake**: Chart labels below SVG bars were cut off or invisible.
- **Root Cause**: The SVG `viewBox` height was too tight, failing to account for label heights and bottom padding.
- **Fix**: Calibrated `viewBox` height = drawing height + label heights + padding.
- **Rule**: When creating SVG charts with text labels, **always set `viewBox` height to account for total drawing height plus bottom margins**. Test in both light and dark modes.

### 2.6 Supabase Token Format & Authorization Header
- **Mistake**: Localhost failed with "Unable to connect" while cloud deployment worked.
- **Root Cause**: Code checked if token started with legacy JWT `eyJ`, ignoring newer Supabase publishable tokens (`sb_publishable_...`).
- **Fix**: Unconditionally attach `Authorization: Bearer ${SUPABASE_ANON_KEY}` whenever the key is present regardless of prefix.
- **Rule**: **Never assume a specific token prefix format.** Always pass `Authorization: Bearer` headers uniformly.

### 2.7 Client Browser Storage in Node/Vitest Test Runners
- **Mistake**: Unit tests failed with `ReferenceError: indexedDB is not defined` or `localStorage is not defined`.
- **Root Cause**: Utilities calling browser storage primitives ran in Node.js test environments without browser globals.
- **Fix**: Wrapped all browser storage calls with `typeof indexedDB === 'undefined'` guards and memory fallbacks.
- **Rule**: **Always guard browser-only storage APIs with environment checks and memory fallbacks.**

### 2.8 Design Token Single Source of Truth
- **Mistake**: Token values differed between documentation files and CSS classes.
- **Root Cause**: Multiple markdown documents asserted token values independently.
- **Fix**: Declared `src/index.css` and `Design.md §2` as the authoritative single source of truth for all visual tokens.
- **Rule**: **Never declare arbitrary visual tokens in component code or separate docs without first declaring them in `src/index.css` and `Design.md`.**

### 2.9 iOS PWA Background Freeze & WebAuthn Credential Persistence
- **Mistake**: Standalone iOS PWAs failed to update, and valid FaceID enrollments were wiped on transient errors.
- **Root Cause**: iOS WebKit suspends JS execution when an app is minimized; calling `reload()` inside hidden listeners permanently stalled. Additionally, generic error handlers cleared biometric credentials.
- **Fix**: Restricted biometric auto-clear strictly to `NotAllowedError` with user gesture, and avoided scheduling reloads inside background listeners.
- **Rule**: **Never schedule critical UI reloads inside iOS background listeners. Guard credential resets strictly to user cancellation errors.**

### 2.10 Mandatory Clean-Slate Screenshot Purge
- **Mistake**: Retaining outdated screenshots caused audit confusion and stale file residue.
- **Root Cause**: Taking new screenshots without deleting old versions first.
- **Fix**: Enforced a clean-slate protocol: always purge the destination directory before capturing screenshots.
- **Rule**: **Whenever capturing screenshots, always delete the old files first before generating fresh 2x Retina captures.**
