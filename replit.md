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
- Android target tablets have 6–12 GB RAM; the user's primary device is a 12 GB MatePad 12X. Smoothness across the whole app is the first priority. Keep finger movement 1:1 in both directions and let animation frames follow the display refresh rate; yield PDF.js work during scrolling and writing. Open PDFs as soon as the document and current-page geometry are ready; never block the reader on whole-document low-resolution preview generation. Reuse valid 240px-wide locally persisted previews and generate missing ones gradually in the background, beginning with the current page and two pages ahead; show cached previews during fast scrolling or page jumps, and generate a yielding 240px preview for a visible Android page that misses cache while scrolling. Keep new full-quality and offscreen raster work paused during movement, pinch zoom, and active writing; reuse an already-rendered full-quality cache on slow movement, then resume new full-quality work after 140 ms idle. Keep the combined Android preview caches within 10 GiB: up to 9 GiB for 240px previews and 1 GiB for higher-detail previews of the current page and next two pages. Do not pre-render the whole PDF at full resolution. Allow Android image-cache ceilings of 512 MiB at 12 GB or more, 384 MiB at 8 GB to under 12 GB, 192 MiB at 6–8 GB, and 96 MiB below 6 GB; shrink the RAM cache from actual available memory. After settling, prioritize the current page, two pages ahead, and one page behind at full quality. Use hysteresis between fast and slow thresholds and preserve the browser/Windows renderer and cache behavior.
- Keep PDF scroll rendering consistent on Android, web, and Windows: preserve 1:1 movement, pause full-quality rasters during motion, and show low-resolution previews for visible pages. After 140 ms idle, prioritize the current page, two forward pages, then one page behind; reverse the window when scroll direction reverses, and allow a third only with stable frame/render measurements and at least 16 MiB of cache headroom. On Android's single render slot, a visible priority-0 page must preempt a lower-priority active full raster, including across split panes, then let that raster retry behind visible pages. Keep the byte-bounded cache and retain recent/forward pages without exceeding its budget. Do not pre-render every page at full resolution.
- Android-only PDF storage and zoom behavior stays separate: reuse valid locally persisted 240px page previews when available, never require complete preview coverage before opening a PDF, index missing previews after later page-setting changes while idle, and use memory-aware cache ceilings. In Android landscape, use a full-page raster through 250% when it fits the memory-aware pixel ceiling; above that or beyond the ceiling, keep the viewport-tile renderer. The shared motion and settled-prefetch behavior applies to web and Windows too; the persistent preview cache and landscape tile policy do not.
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
