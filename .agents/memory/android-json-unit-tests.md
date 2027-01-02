---
name: Android JSON unit tests
description: JVM test requirements for Android-native code that uses JSONObject and JSONArray.
---

Android local unit tests that exercise canonical annotation JSON must use a real `org.json` implementation on the test runtime, not only Android's mocked framework classes.

**Why:** Android's mockable `org.json` methods can throw at runtime, masking otherwise valid native annotation tests.

**How to apply:** when adding Kotlin JVM tests that call `JSONObject` or `JSONArray` methods, ensure the Android app module has a test-scoped JSON implementation and verify it through GitHub Actions.
