---
name: Android 17 local-network permission
description: Runtime permission required for local network hosting and peer traffic when targeting Android API 37.
---

Apps targeting Android API 37 must declare `android.permission.ACCESS_LOCAL_NETWORK` and request it at runtime before local-network traffic. Without the grant, LAN listeners and peer connections can fail, leaving pairing information such as the QR unavailable.

**Why:** Android's local-network protections apply to incoming and outgoing TCP/UDP traffic for apps targeting API 37 or newer.

**How to apply:** Request permission in context before the first host, discovery, or peer-connection action. Keep Windows behavior unchanged and report permission denial clearly; do not treat a missing QR as a QR-rendering bug until host startup succeeds.
