---
name: GitHub Actions proxy access
description: Work around GitHub CLI job-log endpoints that bypass Replit's GitHub proxy.
---

When the Replit GitHub proxy is the active host, use direct `gh api` routes for Actions status, jobs, artifacts, and workflow dispatch. `gh run view`/`gh run watch` may follow public `api.github.com` URLs, and `gh workflow run` can fail with `malformed version:` even when direct API dispatch works.

**Why:** GitHub CLI subcommands can route around the authenticated proxy or misread its server version; direct API calls stay on the authenticated host.

**How to apply:** use `gh api --hostname github.replit.internal` with repository-relative REST paths, including `POST .../actions/workflows/{workflow}/dispatches`; verify the returned run's `head_sha` and artifact metadata through the same host.
