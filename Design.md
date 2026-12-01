# 🎨 Design System & Visual Specification — Family Portfolio Tracker

**Document Version**: 3.4  
**Design Philosophy**: Antigravity Cyber-Zen & Liquid Glass Dynamic Navigation  
**Authoritative Token Source**: `src/index.css` & `Design.md §2`  

---

## 1. Design Philosophy: Antigravity Cyber-Zen & Liquid Glass

The user interface embodies weightless suspension, calm cognitive clarity, and tactile responsiveness:
- **Atmospheric Suspension over Void**: Replaces heavy opaque footers with ambient cosmic depth (`#040711`) layered with soft radial nebula meshes (cyan `#06b6d4`, celestial violet `#a855f7`, emerald aura `#10b981`).
- **Liquid Glass Optics**: High-refraction frosted glass cards and floating docks with `backdrop-blur-2xl`, luminous 1px specular edges, and soft ambient drop shadows.
- **Concentric Inner Lens Navigation**: Floating navigation pills featuring inner frosted glass capsules that align with outer border curvatures for a fluid, physical feel.

---

## 2. Authoritative Design Tokens

> ⚠️ **Design Token Invariant**: Never introduce hardcoded hex colors, corner radii, or ad-hoc shadow classes in component code. All visual tokens must map directly to CSS Custom Properties declared in `src/index.css`.

### 2.1 Theme Palette & Canvas Tokens

| Token Name | Dark Mode (Cyber-Zen) | Light Mode (Crisp Canvas) | Purpose / Usage |
| :--- | :--- | :--- | :--- |
| `--app-background` | `#040711` | `#f8fafc` | Root canvas / viewport background |
| `--surface` | `rgba(15, 23, 42, 0.65)` | `rgba(255, 255, 255, 0.78)` | Primary cards, table bodies, modal surfaces |
| `--surface-secondary` | `rgba(30, 41, 59, 0.7)` | `rgba(241, 245, 249, 0.85)` | Inset metrics, filter bars, table headers |
| `--surface-solid` | `#0b1120` | `#ffffff` | Solid backdrop for bottom sheets & popovers |
| `--border-subtle` | `rgba(255, 255, 255, 0.09)` | `rgba(203, 213, 225, 0.6)` | Standard card and divider borders |
| `--border-luminous` | `rgba(56, 189, 248, 0.3)` | `rgba(2, 132, 199, 0.25)` | Top specular highlight and active card borders |

### 2.2 Typography & Hierarchy Tokens

| Token Name | Dark Mode Value | Light Mode Value | Usage |
| :--- | :--- | :--- | :--- |
| `--text-primary` | `#f8fafc` | `#0f172a` | Large valuations, card headers, table values |
| `--text-secondary` | `#cbd5e1` | `#334155` | Secondary metrics, subtitles, labels |
| `--text-tertiary` | `#94a3b8` | `#475569` | Timestamps, currency prefixes, field notes |

### 2.3 Semantic Financial Colors

| Semantic State | Base Color Token (Dark / Light) | Soft Background Token (`-soft`) | Contrast Ratio (WCAG) |
| :--- | :--- | :--- | :--- |
| **Positive / Returns** | `--positive`: `#10b981` / `#15803d` | `--positive-soft`: `rgba(16, 185, 129, 0.16)` / `rgba(21, 128, 61, 0.14)` | $> 4.5:1$ (AA compliant) |
| **Negative / Loss** | `--negative`: `#f43f5e` / `#e11d48` | `--negative-soft`: `rgba(244, 63, 94, 0.16)` / `rgba(225, 29, 72, 0.12)` | $> 4.5:1$ (AA compliant) |
| **Warning / Reminder** | `--warning`: `#f59e0b` / `#b45309` | `--warning-soft`: `rgba(245, 158, 11, 0.16)` / `rgba(245, 158, 11, 0.1)` | $> 4.5:1$ (AA compliant) |
| **Primary Accent** | `--accent-blue`: `#38bdf8` / `#0284c7` | `--accent-blue-soft`: `rgba(56, 189, 248, 0.14)` / `rgba(2, 132, 199, 0.08)` | $> 4.5:1$ (AA compliant) |
| **Bullion / Gold** | `--asset-gold` (`--gold`): `#facc15` | `--surface-gold-soft`: `transparent` / `rgba(254, 243, 199, 0.45)` | $> 4.5:1$ (AA compliant) |
| **Navigation Active Glass** | `--nav-selected-bg`: `rgba(56, 189, 248, 0.18)` / `rgba(2, 132, 199, 0.16)` | `--nav-tab-idle-bg`: `rgba(255, 255, 255, 0.065)` / `0.38` | $> 4.5:1$ (AA compliant) |

### 2.4 Radii & Shadow Tokens

| Category | Token Name | Value (Dark / Light) | Description |
| :--- | :--- | :--- | :--- |
| **Corner Radii** | `--radius-small` | `8px` | Badges, small inputs, buttons |
| | `--radius-medium` | `12px` | List items, action chips, inner cards |
| | `--radius-large` / `--radius-sheet` | `16px` / `24px` | Primary cards & modal dialogs / mobile bottom sheets (`--radius-xl: 22px` desktop) |
| | `--radius-pill` | `9999px` | Navigation pills, filter capsules |
| **Elevations** | `--shadow-card` | `0 10px 30px -5px rgba(0, 0, 0, 0.5)` / `0 2px 8px rgba(0, 0, 0, 0.08)` | Translucent card depth with specular inner refraction (`inset 0 1px 0 rgba(255, 255, 255, 0.1 / 0.95)`) |
| | `--shadow-floating` / `--shadow-modal` | `0 25px 50px -12px rgba(0, 0, 0, 0.75)` / `0 20px 40px -10px rgba(15, 23, 42, 0.12)` | Floating elevation and modal dialogs with top specular highlight |
| | `--shadow-luminous` | `0 0 30px rgba(56, 189, 248, 0.25)` / `0 0 25px rgba(2, 132, 199, 0.18)` | Active element luminous aura |

---

## 3. Navigation Architecture

### 3.1 Desktop Sidebar Navigation (`md:` and above)
- Sticky left navigation sidebar (`w-60` / 240px) with border divider and smooth active highlights.
- High-level sections:
  1. **Smart AI Import** (Sticky top CTA button)
  2. **Family Members** (`Family Overview`, `Rammohan`, `Padmavathi`, `Sai Laxmi`, `Add Member`)
  3. **Assets & Holdings** (`Stocks & ETFs`, `Fixed Deposits`, `Recurring Deposits`, `SIP Mutual Funds`, `Gold Holdings`, `Real Estate`, `Insurance Cover`)
  4. **Tools & Vault** (`Document Vault`, `Tax Harvesting`) — Backup/Restore & PIN Lock controls reside in [`Header.tsx`](src/components/Header.tsx).

### 3.2 Liquid Glass Suspended Mobile Dock (`< 768px`)
- **Dimensions & Offset**: Max width `420px` centered (`mx-auto`), Inner tab row height `68px` (`padding: 6px 8px` for an ~`80px` pill height), Curvature `var(--radius-pill)` (`9999px`), Floating bottom clearance `max(calc(env(safe-area-inset-bottom, 0px) + 12px), 16px)`.
- **Surface**: Frosted liquid glass (`--nav-glass-bg`, `backdrop-filter: blur(30px) saturate(1.65)`) with subtle specular perimeter border (`--nav-glass-border`) and soft elevation shadow (`--nav-glass-shadow`).
- **5-Tab Hierarchy**: `Home`, `Stocks`, `Funds`, `Deposits`, `More`.
- **Active Pill Lens Indicator**: Active tab renders an asset-colored frosted capsule wrapping both icon and label (`maxWidth: 72px`, `height: 60px`, `borderRadius: 24px`, `color-mix(in srgb, ${accent} 19%, var(--surface-solid))` with 0.5px specular edge and soft colored glow).
- **Per-Tab Accent Colors**:
  - `Home`: Sky Blue (`var(--accent-blue)`)
  - `Stocks`: Emerald (`var(--positive)`)
  - `Funds`: Purple (`var(--asset-sip)`)
  - `Deposits`: Cyan (`var(--asset-fd)`)
  - `More`: Rose Accent (`var(--accent-rose)`)
- **Scroll-Aware Minimization**: Tracks scroll position per container via `WeakMap<Element, number>`; automatically collapses smoothly on scroll down (`translateY(calc(100% + 24px))`) and restores on scroll up or near page top (`scrollY < 40`).
- **More Asset Classes Drawer**: Slide-up sheet (`max-height: 88vh`, solid background `bg-[var(--surface-solid)]`, frosted backdrop blur) exposing Smart AI Import and all 6 secondary asset categories in a single-column staggered stack of functional glass cards.
- **Accessible Motion & Reduced-Motion Mode**: Honors `prefers-reduced-motion: reduce` by zeroing out spring transitions and bounce physics via `useReducedMotion()`. All tab buttons and drawer items provide ARIA attributes (`aria-current="page"`, `aria-label`, `role="status"` on badges) and automatic keyboard focus restoration upon sheet dismissal.

---

## 4. Mobile Design Contract ("Do Not Regress" Rules)

All mobile views (`< 768px`) **must strictly adhere** to the following contract:

```text
┌────────────────────────────────────────────────────────┐
│ 1. Hero Question Card (Max 2 Secondary Metrics)        │
│    "What are my holdings worth today?"                 │
├────────────────────────────────────────────────────────┤
│ 2. Segmented Family Pill Filter (44px+ touch targets)  │
│    [All Family]  [Rammohan]  [Padmavathi]  [Sai Laxmi] │
├────────────────────────────────────────────────────────┤
│ 3. Instant Search Input Bar                            │
│    [ 🔍 Search holdings...                           ] │
├────────────────────────────────────────────────────────┤
│ 4. 56px Interactive Touch Rows                         │
│    [Icon] Title & Metadata ... Value & Return [Chevron]│
└────────────────────────────────────────────────────────┘
```

### 4.1 Plain-Language Hero Phrasing
Every mobile screen answers one plain-language question upfront using `line-clamp-2 leading-tight` (never single-line truncation):
- **Stocks**: *"What are my holdings worth today?"*
- **Fixed Deposits**: *"How much is locked and what matures next?"*
- **Recurring Deposits**: *"How much is locked and what matures next?"*
- **Mutual Funds & SIPs**: *"What are our mutual funds worth today?"*
- **Gold & Bullion**: *"What is our bullion worth today?"*
- **Real Estate**: *"What is our property worth today?"*
- **Insurance**: *"How much cover do we have and what needs renewal?"*
- **Document Vault**: *"Are our records safe and current?"*
- **Tax Harvesting**: *"How much loss can be harvested?"*

### 4.2 Strict 2-Metric Secondary Cap
- Secondary metric count in [`MobileAssetRegistry.tsx`](src/components/ui/MobileAssetRegistry.tsx) is capped at exactly 2 items via `.slice(0, 2)` to prevent hero bloat on small devices like iPhone SE (375px).

### 4.3 Unified Tokenized Badges ([`AppBadge.tsx`](src/components/ui/AppBadge.tsx))
All pills and badges across the application must use `AppBadge`. Supported variants:
- `positive`: Emerald pill for gains / returns.
- `negative`: Rose pill for losses / overdue policies.
- `warning`: Amber pill for near-term reminders.
- `urgency`: Pulsing dot badge for events due within 30 days.
- `info`: Blue pill for neutral counts and status flags.
- `encrypted`: Monospaced, calm muted pill with shield icon for cryptographic security.

### 4.4 Action Priority Contract
- **Urgent Renewals**: Insurance policies due within 30 days show a prominent pulsing urgency badge directly below the policy title.
- **Harvest Actions**: Tax harvesting rows display a high-contrast green **"Harvest"** action chip taking visual priority over generic taps.
- **FAB Suppression**: The Floating Action Button (`+`) is hidden on pure analytical screens (`activeAsset === 'tax'`) so it never competes with harvest actions.
- **Safe-Area Clearance**: Content containers reserve `pb-28` (112px), and the FAB (`min-w-[50px] min-h-[50px]`) is elevated (`bottom-[calc(6.75rem+env(safe-area-inset-bottom,0px))]`) cleanly above the `68px`-row floating dock.
- **Automated Capture Hygiene**: Automated screenshot capture mode (`data-capture-mode="true"`) suppresses transient price warning alerts (`.stale-price-banner`), and `data-capture-hide-nav="true"` cleanly hides `.fab-container` and bottom navigation dock, preventing mid-page button freezing during full-page document captures.
- **Multi-Line Asset Titles**: Long asset names on mobile cards (e.g. `GoldHoldingCard.tsx`) wrap gracefully via `line-clamp-2 leading-tight break-words` with top-aligned icons, eliminating premature text clipping.

---

## 5. Dashboard Bento 2.0 Grid & High-Agency Frontend Design

To enforce high-agency visual design and anti-generic visual rhythm, the Home dashboard overview employs the **Bento 2.0** architecture governed by [`.agents/skills/front-end-design/SKILL.md`](.agents/skills/front-end-design/SKILL.md):

### 5.1 Asymmetric 70/30 Hero Hierarchy
Instead of uniform equalized cards, [`HomeDashboardWidgets.tsx`](src/layouts/HomeDashboardWidgets.tsx) adopts a 12-column grid layout:
- **Hero Block (`lg:col-span-8` / 70% width)**: Houses the interactive **Net Worth Timeline Chart**, giving primary financial trajectory prominence.
- **Companion Pillar (`lg:col-span-4` / 30% width)**: Houses the **Asset Class Allocation Donut**. On desktop `lg`/`xl` (`1024px–1535px`) viewports inside the 30% Bento pillar, the chart stacks vertically (`lg:flex-col 2xl:flex-row` with compact `lg:w-[155px]`) so the slice legend never truncates, switching to horizontal side-by-side at `2xl:` (`>= 1536px`).
- **Row 2 Symmetrical Foundation (`lg:col-span-6` each)**: Asset Comparison Bar Chart side-by-side with the AI Portfolio Assistant.

### 5.2 Liquid Glass Specular Refraction
All cards (`.apple-card`, `.antigravity-card`, `.hero-networth-card`) and tokenized pills ([`AppBadge.tsx`](src/components/ui/AppBadge.tsx)) feature physical liquid glass refraction optics:
- **Dark Mode**: 1px specular inner refraction border: `box-shadow: var(--shadow-card), inset 0 1px 0 rgba(255, 255, 255, 0.08)`.
- **Light Mode**: Luminous glass highlight: `box-shadow: var(--shadow-card), inset 0 1px 0 rgba(255, 255, 255, 0.95)`.
- **Hover Ascension**: Spring ascension (`translateY(-2px)`) with intensified specular inner shadow (`inset 0 1px 0 rgba(255, 255, 255, 0.12)`).

### 5.3 Perpetual Live Motion & Tactile Feedback
- **Live Market Indicator**: A pulsing emerald live beacon (`w-1.5 h-1.5 rounded-full bg-[var(--positive)] animate-pulse`) next to "Today's Return" in [`SummaryCards.tsx`](src/components/SummaryCards.tsx) signals active intraday price movement.
- **Tactile Spring Press**: `.ios-press` uses refined cubic-bezier spring physics with `-translate-y-0.5` on hover and `scale(0.97)` on active press.

