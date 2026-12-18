---
name: External AI assistant sessions
description: Product decision for assistant-site selection and persistent native sign-in data.
---

Use one configurable AI-assistant chooser for ChatGPT, Gemini, Claude, and user-added public HTTPS sites. The user can enable providers and select a default. Keep Android and Windows site sign-in data persistent across app launches, but isolated from PDF, annotation, and main app storage; provide a deliberate clear-data control. Web sessions remain controlled by the external browser.

Keep the focused native panel controls consistent between AI assistants and external translation sites: title, move, minimize-to-bubble, and resize. Only assistant sites use the persistent browser profile.

**Why:** the user approved one unified shortcut and asked not to repeat site sign-in on Android and Windows; they also asked the translation and AI panels to share the same resize and collapse behavior.

**How to apply:** never pass selected document text to a provider automatically; use a separate native browser profile for provider sites, and keep the ordinary scientific browser ephemeral.
