Source: https://developer.chrome.com/docs/webview
Title: WebView overview  |  Chrome for Developers
Fetched: 2026-12-08T10:04:16.947Z

[Skip to main content](https://developer.chrome.com/docs/webview#main-content)

[![Chrome for Developers](https://www.gstatic.com/devrel-devsite/prod/vb4b03099cc75a4c275280b885e0c433ed42d1b2bf24a1b5034f63b17a1c1c826/chrome/images/lockup.svg)](https://developer.chrome.com/)

`/`

Language

- [English](https://developer.chrome.com/docs/webview)
- [Deutsch](https://developer.chrome.com/docs/webview?hl=de)
- [Español – América Latina](https://developer.chrome.com/docs/webview?hl=es-419)
- [Français](https://developer.chrome.com/docs/webview?hl=fr)
- [Indonesia](https://developer.chrome.com/docs/webview?hl=id)
- [Italiano](https://developer.chrome.com/docs/webview?hl=it)
- [Nederlands](https://developer.chrome.com/docs/webview?hl=nl)
- [Polski](https://developer.chrome.com/docs/webview?hl=pl)
- [Português – Brasil](https://developer.chrome.com/docs/webview?hl=pt-br)
- [Tiếng Việt](https://developer.chrome.com/docs/webview?hl=vi)
- [Türkçe](https://developer.chrome.com/docs/webview?hl=tr)
- [Русский](https://developer.chrome.com/docs/webview?hl=ru)
- [עברית](https://developer.chrome.com/docs/webview?hl=he)
- [العربيّة](https://developer.chrome.com/docs/webview?hl=ar)
- [فارسی](https://developer.chrome.com/docs/webview?hl=fa)
- [हिंदी](https://developer.chrome.com/docs/webview?hl=hi)
- [বাংলা](https://developer.chrome.com/docs/webview?hl=bn)
- [ภาษาไทย](https://developer.chrome.com/docs/webview?hl=th)
- [中文 – 简体](https://developer.chrome.com/docs/webview?hl=zh-cn)
- [中文 – 繁體](https://developer.chrome.com/docs/webview?hl=zh-tw)
- [日本語](https://developer.chrome.com/docs/webview?hl=ja)
- [한국어](https://developer.chrome.com/docs/webview?hl=ko)

[Sign in](https://developer.chrome.com/_d/signin?continue=https%3A%2F%2Fdeveloper.chrome.com%2Fdocs%2Fwebview&prompt=select_account)

- [Docs](https://developer.chrome.com/docs)
- [WebView](https://developer.chrome.com/docs/webview)

- On this page
- [WebView updates](https://developer.chrome.com/docs/webview#webview_updates)
- [Chrome for Android and WebView](https://developer.chrome.com/docs/webview#chrome_for_android_and_webview)
  - [Does WebView have feature parity with Chrome for Android?](https://developer.chrome.com/docs/webview#does_webview_have_feature_parity_with_chrome_for_android)
- [Hardware sensor API support](https://developer.chrome.com/docs/webview#hardware_sensor_api_support)
  - [Should I enable hardware acceleration?](https://developer.chrome.com/docs/webview#should_i_enable_hardware_acceleration)

- [Home](https://developer.chrome.com/)
- [Docs](https://developer.chrome.com/docs)
- [WebView](https://developer.chrome.com/docs/webview)

Was this helpful?

# WebView overview    Stay organized with collections      Save and categorize content based on your preferences.

- On this page
- [WebView updates](https://developer.chrome.com/docs/webview#webview_updates)
- [Chrome for Android and WebView](https://developer.chrome.com/docs/webview#chrome_for_android_and_webview)
  - [Does WebView have feature parity with Chrome for Android?](https://developer.chrome.com/docs/webview#does_webview_have_feature_parity_with_chrome_for_android)
- [Hardware sensor API support](https://developer.chrome.com/docs/webview#hardware_sensor_api_support)
  - [Should I enable hardware acceleration?](https://developer.chrome.com/docs/webview#should_i_enable_hardware_acceleration)

Published: February 28, 2014, Last updated: December 18, 2024

The WebView component is based on the Chromium open source project.
WebView shares the same rendering engine as Chrome for Android, so
rendering should be consistent between the WebView and Chrome.
Also, WebView has an APK so it can be updated separately from Android.

- If you're want to develop a WebView-based Android application, read the
[get started guide](https://developer.chrome.com/docs/webview/get-started).
- If you primarily plan to show external web content inside of your app,
you should consider [Custom Tabs](https://developer.chrome.com/docs/android/custom-tabs) instead.
- For tips on scaling WebView content for mobile devices, see
[Pixel-Perfect UI in the WebView](https://developer.chrome.com/docs/webview/pixel-perfect).

WebView also supports [remote debugging](https://developer.chrome.com/docs/devtools/remote-debugging/webviews) using the Chrome DevTools.

## WebView updates

WebView auto-updates for mobile devices. To future-proof your app, you can
use the [Beta WebView](https://developer.android.com/develop/ui/views/layout/webapps/webview-testing)
to test versions of WebView before it launches.

## Chrome for Android and WebView

WebView is built on top of the open source Chromium project, but it doesn't
share data with Google Chrome.

In Android 7 (Nougat), 8 (Oreo), and 9 (Pie), WebView is built into Chrome. As
they share so much underlying code, this saves space and memory on your device.
However, Chrome and WebView don't share any data. You can disable Google Chrome
at any time, and WebView will switch to a standalone version that isn't combined
with Chrome.

In Android 10 (Q), WebView and Chrome still share most of their code to save
space and memory on your device, but now appears as two separate apps. There is
no longer any special behavior when disabling Chrome.

### Does WebView have feature parity with Chrome for Android?

For the most part, features that work in Chrome for Android should work in a
WebView.

Although WebView and Google Chrome share a package in Android 7, 8, and 9, they
don't share Google Chrome-specific features. For example, Sync and Data-Saver
aren't available inside of WebView.

## Hardware sensor API support

Some APIs can be used to access the hardware sensors on an Android device.
Chrome for Android supports a few of these APIs but not all of them are enabled in the WebView.

| API | WebView v33 | WebView v55 |
| --- | --- | --- |
| [Geolocation API](https://developer.mozilla.org/docs/Web/API/Geolocation_API) (requires `android.permission.ACCESS_COARSE_LOCATION` or `android.permission.ACCESS_FINE_LOCATION` permissions) | ✓ | ✓ |
| [Device Orientation API](https://developer.mozilla.org/docs/Web/API/Window/deviceorientation_event) | x | ✓ |
| [Media Capture and Streams](https://developer.mozilla.org/docs/Web/API/Media_Streams_API) | x | ✓ |
| [Vibration API](https://developer.mozilla.org/docs/Web/API/Vibration_API) (requires `android.permission.VIBRATE` permission) | ✓ | ✓ |

### Should I enable hardware acceleration?

Hardware acceleration is enabled by default.

Was this helpful?

Except as otherwise noted, the content of this page is licensed under the [Creative Commons Attribution 4.0 License](https://creativecommons.org/licenses/by/4.0/), and code samples are licensed under the [Apache 2.0 License](https://www.apache.org/licenses/LICENSE-2.0). For details, see the [Google Developers Site Policies](https://developers.google.com/site-policies). Java is a registered trademark of Oracle and/or its affiliates.

Last updated 2024-12-18 UTC.




\[\[\["Easy to understand","easyToUnderstand","thumb-up"\],\["Solved my problem","solvedMyProblem","thumb-up"\],\["Other","otherUp","thumb-up"\]\],\[\["Missing the information I need","missingTheInformationINeed","thumb-down"\],\["Too complicated / too many steps","tooComplicatedTooManySteps","thumb-down"\],\["Out of date","outOfDate","thumb-down"\],\["Samples / code issue","samplesCodeIssue","thumb-down"\],\["Other","otherDown","thumb-down"\]\],\["Last updated 2024-12-18 UTC."\],\[\],\[\]\]