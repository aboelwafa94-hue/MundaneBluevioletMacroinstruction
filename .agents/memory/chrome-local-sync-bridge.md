---
name: Chrome local-sync bridge
description: Security boundaries for using the Replit preview as a browser client to the installed local-sync app.
---

Use a loopback-only browser bridge in the installed app rather than connecting from browser JavaScript directly to peers. The native app must continue to enforce the existing peer TLS certificate fingerprint pinning; browser fetch cannot safely ignore a self-signed certificate without weakening that trust model. Bind only to `127.0.0.1`, require HTTPS-origin CORS plus a short-lived token established with the app's pairing code, and keep LAN peer transfers in native Rust. Do not proxy document content through Replit or another cloud service.

**Why:** The user wants the Replit preview opened in Chrome to control the installed app, while documents and sync remain local and peer certificate pinning stays intact.

**How to apply:** Any future Chrome/browser sync feature must preserve the loopback, origin, session, and native TLS boundaries; make the installed app active first, then let Chrome request Local Network Access on its HTTPS site origin. For Windows diagnostics, distinguish a local listener bind failure from an inbound peer connection blocked by policy; recommend allowing the app on Private networks only for the latter, never disabling the firewall.
