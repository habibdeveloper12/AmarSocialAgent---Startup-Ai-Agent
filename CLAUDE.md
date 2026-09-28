# AmarSocialChat — engineering conventions

Multi-tenant social media, messaging, AI sales/voice and ads SaaS. React 19 + TS + Vite 8, Tailwind v4, Radix-based UI kit (shadcn-style, hand-written in `src/components/ui`), Framer Motion 13, Recharts 3, @xyflow/react 12, TanStack Query 5 / Table 8, Supabase.

## Running
- `npm run dev` → http://localhost:5180. `.env.local` `VITE_DATA_MODE=demo` runs fully in-browser; `supabase` uses local Supabase (`npx supabase start`, `npx supabase db reset`, `npm run fn:serve`).
- Demo logins (password `Demo1234!`): owner@, admin@, manager@, agent@, agent2@, viewer@ `amarsocialchat.demo`.
- Hosted Supabase: `supabase db push` can fail (no DB password / temp login role) — apply migrations with `node scripts/apply-migrations.mjs <ref> supabase/migrations`. Deploy Edge Functions one at a time (`npx supabase functions deploy <name> --use-api`); the bulk deploy hits a TransportError. Secrets: `npx supabase secrets set --env-file supabase/functions/.env`.
- Real AI (server-only secrets in `supabase/functions/.env`, gitignored): `LLM_PROVIDER=gemini|anthropic`, Voyage embeddings, all behind the `ai_cache` response/embedding cache (`_shared/adapters/cache.ts`). Never expose keys via `VITE_*`.
- Production = hosted project `dakfqztgagizcyzwrjmw` (free plan, no demo data). `.env.local` `VITE_DATA_MODE=supabase` points at it, so demo logins don't exist there — use `VITE_DATA_MODE=demo` for demos and for `scripts/shot.mjs`.
- Demo tools: `DEMO_TOOLS` (src/data/backend.ts) hides Simulate buttons / demo login unless demo mode or `VITE_DEMO_TOOLS=true`. Server: without `ALLOW_SIMULATE=true`, simulate is rejected and mock channel/ads/telephony adapters become "coming soon" errors (`adapters/registry.ts`).
- AI cost cap: `AI_DAILY_LIMIT` per workspace per day (`ai_usage_daily`, checked in `serve.ts`). Errors go to Sentry (`VITE_SENTRY_DSN` web, `SENTRY_DSN` functions via `_shared/monitoring.ts`). Cron jobs: `scripts/setup-cron.sql`.
- Test logins: production DB holds the demo agency again (seed) for role testing; `VITE_DEMO_LOGINS=true` shows the role buttons (turn off before launch). Platform super-admins are rows in `platform_admins`; `/admin` + `platform-admin` Edge Function. Demo super-admin (`superadmin@amarsocialchat.demo`, random password in `.env.local` only) shows on the login page in local dev only.
- Meta (Facebook/Instagram) is REAL when META_APP_ID/SECRET are set: _shared/meta.ts (Graph v26), meta-connect function (Login for Business → pick Pages → encrypted Page tokens), webhook (signed, async, de-duplicated by external_id). Frontend: VITE_META_APP_ID, /channels/callback (MetaCallback). Seeded channels (no stored token) fall back to mock. App webhooks are registered via POST /{app-id}/subscriptions. History import + insights: _shared/metaSync.ts (on connect, channel menu, hourly cron meta-sync-hourly → meta-connect step sync-all). meta-callbacks handles deauthorise/data-deletion signed requests (channels matched by settings.meta_user_id). Media/attachments upload to the media storage bucket via backend.uploadFile — never send blob:/data: URLs to platforms.
- Legal pages: `/terms`, `/privacy`, `/data-deletion` (`src/features/legal/`, business details in `company.ts`).
- `npx tsc -b --noEmit` must stay clean. `npm run seed:sql` regenerates `supabase/seed.sql` after changing `core/seed.ts`.
- Screenshots: `MSYS_NO_PATHCONV=1 node scripts/shot.mjs <outDir> [--dark] [--mobile] /route ...` (logs in as the demo owner, reports console errors).

## Architecture (do not bypass)
- `supabase/functions/_shared/core/` = **pure TS shared by browser and Edge Functions** (import as `@shared/...` in the app, always with `.ts` extension). Contains:
  - `types.ts` — row type for every table (`Tables`, `Row<'table'>`). Schema mirror of `supabase/migrations/*_core.sql`.
  - `channels.ts` — channel registry + capability map + messaging-window rules (`CHANNELS`, `channelSupports`, `unsupportedReason`, `messagingWindowState`, `AD_PLATFORMS`).
  - `handlers/*` — server operations (simulate, ai-reply, send-message, publish, ads, voice, knowledge…). Registered in `handlers/index.ts` `HANDLERS`.
  - `adapters/` — `types.ts` interfaces + `mock.ts`. Real adapters live in `_shared/adapters/real/` (Deno only).
- UI never calls adapters. UI → hooks in `src/data/hooks.ts` → `Db` (Supabase or in-memory) or `useInvoke('<handler>')`.
- Demo mode (`src/data/memoryDb.ts`) enforces the same membership/role rules as RLS; writes to service-only tables throw.

## Data hooks (`src/data/hooks.ts`)
- `useList(table, spec?, { key?, enabled? })` — auto-scoped to current workspace. Spec: `{ filters: [f.eq(...), f.in(...), f.search([...cols], term)], order: [{ column, ascending }], limit, offset }` using `f` from `@shared/db.ts`.
- `useRow(table, id)`, `useInfiniteList(table, spec, pageSize)`.
- `useInsert(table, { success? })` (adds `workspace_id`), `useUpdate(table)` → `mutate({ id, patch })`, `useRemove(table)`.
- `useInvoke('<handler>', { success?, invalidate: [tables] })` → `mutate(body)`; `workspaceId` is added automatically.
- Query keys start with the table name; `RealtimeBridge` invalidates by table on change, so lists update live.
- Session: `useWorkspace()` → `{ workspace, workspaceId, role, can(permission), members (with .profile), user, profile, agency, backend }`. `useMemberLookup()(userId)` → profile.
- Permissions: `can('inbox.reply')` etc. from `src/lib/permissions.ts`. Disable (don't hide) controls the user can't use and wrap in `<Tooltip content={permissionHint('...')}>`.

## UI kit
- `@/components/ui/button` (`variant`: default|gradient|secondary|accent|outline|ghost|soft|destructive|link; `size`: default|sm|lg|icon|icon-sm; `loading`).
- `@/components/ui/primitives`: Card, CardHeader, CardTitle, CardDescription, CardContent, Badge (variants default|secondary|accent|outline|muted|success|warning|danger|info|primary), Input, Textarea, Label, Field, Separator, Skeleton, Kbd, Progress.
- `@/components/ui/overlays`: Dialog + DialogContent(title, description, size sm|md|lg|xl) + DialogBody + DialogFooter; Sheet + SheetContent(title, description, side, width); Popover(+Trigger/Content); Tooltip(content); DropdownMenu family.
- `@/components/ui/form-controls`: Select(options), Switch, Checkbox, Slider, Tabs/TabsList/TabsTrigger/TabsContent, UnderlineTabs, Segmented, RadioCards, Avatar(name, size).
- `@/components/common`: PageHeader(title, description, actions), EmptyState(icon, title, description, action, compact), ErrorState, KpiCard, StatusBadge(status), ListSkeleton, CardGridSkeleton, SimpleStat.
- `@/components/channel`: ChannelIcon(type,size), ChannelBadge, ChannelChip, CapabilityGate(channel, capability) — use it on every channel-specific action.
- `@/components/charts`: useChartColors() (fixed-order categorical palette, theme-aware), axisProps(c), ChartTooltip, ChartLegend, ChartCard.
- `@/lib/utils`: cn, fmt (number, compact, currency, percent, date, dateTime, time, relative, short, duration, bytes), initials, sum, groupBy, downloadFile.
- Toasts: `import { toast } from 'sonner'`.

## Design rules (non-negotiable)
- Colours only via tokens: `bg-primary`, `bg-secondary`, `bg-accent`, `bg-surface`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary-soft`, `bg-accent-soft`, `bg-success-soft`, `bg-note` (internal notes), etc. **Text on primary/secondary/accent fills is `text-dark`/`text-primary-foreground` (#393939), never white.** Neutral `#D3D3D3` is never a text colour.
- Links: `text-[#2b6cb0] dark:text-accent`. Rounded 12px (`rounded-xl`), soft shadows (`shadow-soft`, `shadow-lift`), `glass` on overlays.
- Every data view has a skeleton loading state and an `EmptyState` with a CTA. Pages start with `PageHeader`.
- Australian English in all copy (organise, colour, analyse, customise, cancelled, enrol, licence (noun)). Currency AUD via `fmt.currency`.
- Responsive: desktop first, must work at 390px (stack columns, horizontal-scroll tables inside `overflow-x-auto`).
- Charts: one y-axis per chart (never dual-axis), colours from `useChartColors().series` in fixed order (colour follows the entity), 2px lines, bars `radius={[4,4,0,0]}`, recessive grid (`c.grid`, `vertical={false}`), always a `<Tooltip content={<ChartTooltip/>}/>`, legend when ≥2 series. Use `ResponsiveContainer`.
- Accessibility: icon-only buttons need `aria-label`; interactive elements keyboard reachable; don't rely on colour alone (pair status colour with text/icon).

## Module structure
- `src/features/<module>/index.tsx` default-exports the module root; it owns sub-routes with `<Routes>` (routes are mounted at `/<module>/*`). Keep files focused (split components into files in the module folder).
- Full-bleed layouts (no page padding): paths matching `/inbox`, `/ai-agents/:id/flow`, `/voice/agents/:id/flow` (see `AppLayout.tsx`). They must fill `h-[calc(100dvh-4rem)]`.
