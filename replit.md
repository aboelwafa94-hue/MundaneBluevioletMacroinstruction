# Abu El Wafa Studio

Arabic-first, local-only educational PDF annotation workspace with a whiteboard and scientific calculator.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- The study app does not require a database, API server, or credentials. The API and database packages are unused starter infrastructure.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

## Product

The first version is a browser development prototype, not a native EXE. It is intended to be wrapped later as a genuinely offline Windows application using Tauri. See `artifacts/abu-el-wafa/DESKTOP.md`.

## User preferences

- Target Intel Core i5 third generation, 8 GB RAM, Windows 11; prioritize efficient rendering and core workflows.
- Android target tablets have 6–12 GB RAM; the user's primary device is a 12 GB MatePad 12X. Smoothness across the whole app is the first priority. Keep finger movement 1:1 in both directions and let animation frames follow the display refresh rate; yield full and preview PDF.js work during any scrolling motion. Allow rendered-page caches up to 256 MiB on Android devices with 8 GB or more, 128 MiB at 6–8 GB, and 64 MiB below 6 GB; shrink Android caches from actual available memory, and never preload the whole PDF. During slow continuous scrolling, keep the current page and its immediate neighbors at the selected full quality; during fast scrolling, reuse an exact full-resolution raster already in cache without downsampling it, and show consistent low-resolution previews for visible pages that lack a matching full raster plus immediate continuous neighbors, while skipping pages the scroll jumps over. A direct page-number jump should show a low-resolution preview before its full-quality render without waiting for scroll-idle delay. Use hysteresis between the fast and slow thresholds to prevent quality flicker. After 140 ms of scrolling idle, render the current page and its immediate neighbors at the selected quality even if the finger remains down. Pause nonessential neighbor/offscreen rendering during active writing.
- Keep Android PDF fit-width and fit-page behavior separate from manual high zoom: after scrolling settles, render the current page plus two pages in the scroll direction at their fit scales; preserve that two-page minimum even under render pressure, and render a third only when frame/render measurements are healthy and at least 16 MiB remains in the byte-bounded image cache. Give both forward pages full-render priority so they finish before navigation reaches them. Keep recent low-resolution previews when memory pressure evicts older full rasters; evict older images first. Reverse the prefetch direction when scrolling reverses. Do not expand high-zoom tile prefetch as a substitute for this fit-mode page window.
- On Android in landscape, use a full-page raster through 250% when the page fits the memory-aware pixel ceiling; keep the current page and prepare two pages ahead, with a third only when cache headroom and rendering measurements allow it. Retain recently visited pages in the bounded LRU. Above 250%, or when a page exceeds its pixel ceiling, keep the existing viewport-tile renderer. During fast scroll, preserve cached full rasters and show low-quality previews for visible uncached pages; after motion settles, restore the current page first, then prepare following pages. This policy must not change web or Windows rendering.
- PDF image reuse must be keyed by document generation, page, zoom, and rotation. Cache eviction must never touch saved annotations, pen strokes, or source files.
- Arabic-first RTL with optional English labels; dark navy, petrol green, restrained gold.
- No account, cloud sync, analytics, remote API, or server-side document storage. Documents and annotations must stay local.
- Local Sync is direct LAN-first between Android and Windows: never create a hotspot automatically, and use a manually enabled hotspot only when no shared Wi-Fi exists. Preserve TLS certificate pinning, pairing, and transfer verification. For Windows firewall failures, guide users to allow the app on Private networks only; never disable the firewall or open broad/public ports.
- The user uses a touch/thermal stylus with a device called TACT on Windows. Do not assume it exposes a true pen, pressure, eraser, or palm rejection; mouse/touch fallback must remain usable.
- The user teaches with a wireless air-mouse/keyboard remote. Its exact button capabilities are unknown; capture only keys Windows and the browser actually expose.

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
