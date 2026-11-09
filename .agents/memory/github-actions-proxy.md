---
name: GitHub Actions proxy access
description: Work around GitHub CLI job-log endpoints that bypass Replit's GitHub proxy.
---

When the Replit GitHub proxy is the active host, use direct `gh api` routes for Actions status, jobs, artifacts, and workflow dispatch. `gh run view`/`gh run watch` may follow public `api.github.com` URLs, and `gh workflow run` can fail with `malformed version:` even when direct API dispatch works. Job log downloads can return 404 until the job completes; logs containing ANSI escapes require `gh api --allow-escape-sequences`.

**Why:** GitHub CLI subcommands can route around the authenticated proxy or misread its server version; job logs are also unavailable while a job is running and may contain terminal control sequences.

**How to apply:** use `gh api --hostname github.replit.internal` with repository-relative REST paths, including `POST .../actions/workflows/{workflow}/dispatches`; verify the returned run's `head_sha` and artifact metadata through the same host. Fetch job logs after completion with `gh api --allow-escape-sequences --hostname github.replit.internal .../actions/jobs/{job_id}/logs`.
