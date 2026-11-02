---
name: GitHub Actions proxy access
description: Work around GitHub CLI job-log endpoints that bypass Replit's GitHub proxy.
---

When the Replit GitHub proxy is the active host, `gh run list` and direct `gh api` calls can work while `gh run view` or `gh run watch` fails fetching jobs from public `api.github.com`. Poll the run and query jobs through `gh api repos/{owner}/{repo}/actions/runs/{run_id}` and `/jobs` with `GH_HOST=github.replit.internal`.

**Why:** the proxy returns public GitHub URLs for Actions job endpoints, which the CLI may follow outside the authenticated proxy route.

**How to apply:** for Actions status, steps, and dispatches, use `GH_HOST=github.replit.internal gh api` with repository-relative REST paths; treat a CLI 404 on its linked jobs URL as an endpoint-routing issue, not proof the run is missing.
