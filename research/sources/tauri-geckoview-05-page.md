Source: https://github.com/tauri-apps/wry/blob/dev/src/android/kotlin/RustWebView.kt
Title: wry/src/android/kotlin/RustWebView.kt at dev · tauri-apps/wry · GitHub
Fetched: 2026-12-08T10:04:45.189Z

[Skip to content](https://github.com/tauri-apps/wry/blob/dev/src/android/kotlin/RustWebView.kt#start-of-content)

You signed in with another tab or window. [Reload](https://github.com/tauri-apps/wry/blob/dev/src/android/kotlin/RustWebView.kt) to refresh your session.You signed out in another tab or window. [Reload](https://github.com/tauri-apps/wry/blob/dev/src/android/kotlin/RustWebView.kt) to refresh your session.You switched accounts on another tab or window. [Reload](https://github.com/tauri-apps/wry/blob/dev/src/android/kotlin/RustWebView.kt) to refresh your session.Dismiss alert

{{ message }}

## Collapse file tree

## Files

dev

Search this repository(forward slash)` forward slash/`

/

# RustWebView.kt

Copy path

Blame

More file actions

Blame

More file actions

## Latest commit

![bbmediaco](https://avatars.githubusercontent.com/u/237603004?v=4&size=40)![Legend-Master](https://avatars.githubusercontent.com/u/68118705?v=4&size=40)

[bbmediaco](https://github.com/tauri-apps/wry/commits?author=bbmediaco)

and

[Legend-Master](https://github.com/tauri-apps/wry/commits?author=Legend-Master)

[fix(android): don't crash when a URL has no cookies (](https://github.com/tauri-apps/wry/commit/eccc972d3ad5937e1c275ec2ceb2ae5daf1b14ee) [#1838](https://github.com/tauri-apps/wry/pull/1838) [)](https://github.com/tauri-apps/wry/commit/eccc972d3ad5937e1c275ec2ceb2ae5daf1b14ee)

Open commit detailssuccess

2 months agoOct 28, 2026

[eccc972](https://github.com/tauri-apps/wry/commit/eccc972d3ad5937e1c275ec2ceb2ae5daf1b14ee) · 2 months agoOct 28, 2026

## History

[History](https://github.com/tauri-apps/wry/commits/dev/src/android/kotlin/RustWebView.kt)

Open commit details

[View commit history for this file.](https://github.com/tauri-apps/wry/commits/dev/src/android/kotlin/RustWebView.kt) History

98 lines (82 loc) · 2.89 KB

/

# RustWebView.kt

Copy path

Top

## File metadata and controls

- Code

- Blame


98 lines (82 loc) · 2.89 KB

[Raw](https://github.com/tauri-apps/wry/raw/refs/heads/dev/src/android/kotlin/RustWebView.kt)

Copy raw file

Download raw file

You must be signed in to make or propose changes

More edit options

Open symbols panel

Edit and raw actions

1

2

3

4

5

6

7

8

9

10

11

12

13

14

15

16

17

18

19

20

21

22

23

24

25

26

27

28

29

30

31

32

33

34

35

36

37

38

39

40

41

42

43

44

45

46

47

48

49

50

51

52

53

54

55

56

57

58

59

60

61

62

63

64

65

66

67

68

69

70

71

72

73

74

75

76

77

78

79

80

81

82

83

84

85

86

87

88

89

90

91

92

93

94

95

96

97

98

// Copyright 2020-2023 Tauri Programme within The Commons Conservancy

// SPDX-License-Identifier: Apache-2.0

// SPDX-License-Identifier: MIT

@file:Suppress("unused", "SetJavaScriptEnabled")

package{{package}}

importandroid.annotation.SuppressLint

importandroid.webkit.\*

importandroid.content.Context

importandroidx.webkit.WebViewCompat

importandroidx.webkit.WebViewFeature

importkotlin.collections.Map

@SuppressLint("RestrictedApi")

classRustWebView(context:Context, valinitScripts:Array<String>, valid:String): WebView(context) {

val isDocumentStartScriptEnabled:Boolean

init {

settings.javaScriptEnabled =true

settings.domStorageEnabled =true

settings.setGeolocationEnabled(true)

settings.databaseEnabled =true

settings.mediaPlaybackRequiresUserGesture =false

settings.javaScriptCanOpenWindowsAutomatically =true

if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT\_START\_SCRIPT)) {

isDocumentStartScriptEnabled =true

for (script in initScripts) {

WebViewCompat.addDocumentStartJavaScript(this, script, setOf("\*"));

}

} else {

isDocumentStartScriptEnabled =false

}

{{class-init}}

}

funloadUrlMainThread(url:String) {

post {

loadUrl(url)

}

}

funloadUrlMainThread(url:String, additionalHttpHeaders:Map<String, String>) {

post {

loadUrl(url, additionalHttpHeaders)

}

}

overridefunloadUrl(url:String) {

if (!Rust.shouldOverride(id, url)) {

super.loadUrl(url);

}

}

overridefunloadUrl(url:String, additionalHttpHeaders:Map<String, String>) {

if (!Rust.shouldOverride(id, url)) {

super.loadUrl(url, additionalHttpHeaders);

}

}

funloadHTMLMainThread(html:String) {

post {

// A null base URL gives about:blank, which IPC accepts as a request URI.

super.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)

}

}

funevalScript(id:Int, script:String) {

post {

super.evaluateJavascript(script) { result ->

Rust.onEval(this.id, id, result)

}

}

}

funclearAllBrowsingData() {

try {

super.getContext().deleteDatabase("webviewCache.db")

super.getContext().deleteDatabase("webview.db")

super.clearCache(true)

super.clearHistory()

super.clearFormData()

} catch (ex:Exception) {

Logger.error("Unable to create temporary media capture file: "+ ex.message)

}

}

fungetCookies(url:String): String {

val cookieManager =CookieManager.getInstance()

// \`getCookie\` returns null when the URL has no cookies

return cookieManager.getCookie(url) ?:""

}

{{class-extension}}

}

You can’t perform that action at this time.