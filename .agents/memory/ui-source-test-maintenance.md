---
name: UI source-test maintenance
description: How to distinguish stale JSX pattern assertions from regressions.
---

When a source-pattern test fails after a UI refactor, inspect the current component and behavior before changing application code. Keep the test focused on the user-visible contract and current event path instead of an obsolete markup shape.

**Why:** Several tests failed because controls moved into menus or their JSX/accessibility attributes changed while the behavior remained present. Updating those assertions exposed the rest of the test suites without masking a product regression.

**How to apply:** For failures based on `assert.match` against component source, first locate the current control, route, or callback; update only a demonstrably stale assertion, then rerun the full suite.
