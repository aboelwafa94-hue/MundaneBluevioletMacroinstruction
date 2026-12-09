Source: https://firefox-source-docs.mozilla.org/mobile/android/geckoview/consumer/geckoview-quick-start.html
Title: Getting Started with GeckoView — Firefox Source Docs  documentation
Fetched: 2026-12-08T10:04:40.051Z

- [Home](https://source.firefox.dev/docs/index.html)
- [GeckoView](https://source.firefox.dev/docs/mobile/android/geckoview/index.html)
- [Using GeckoView](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/index.html)
- Getting Started with GeckoView
- [Report an issue](https://bugzilla.mozilla.org/enter_bug.cgi?product=Developer+Infrastructure&component=Firefox+Source+Docs%3A+Content&short_desc=Documentation+issue+on+mobile/android/geckoview/consumer/geckoview-quick-start&comment=URL+=+https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html&bug_file_loc=https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html)
/
[View page source](https://github.com/mozilla-firefox/firefox/blob/main/mobile/android/docs/geckoview/consumer/geckoview-quick-start.md)

* * *

# Getting Started with GeckoView [](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#getting-started-with-geckoview "Link to this heading")

How to use GeckoView in your Android app.

_Building a browser? Check out_ [Android Components](https://mozilla-mobile.github.io/firefox-android/), _our collection of ready-to-use support libraries!_

The following article is a brief guide to embedding GeckoView in an app. For a more in depth tutorial on getting started with GeckoView please read the article we have published on [raywenderlich.com](https://www.raywenderlich.com/1381698-android-tutorial-for-geckoview-getting-started).

## [Configure Gradle](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#id1) [](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#configure-gradle "Link to this heading")

You need to add or edit four stanzas inside your module’s `build.gradle` file.

## [1\. Set the GeckoView version](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#id2) [](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#set-the-geckoview-version "Link to this heading")

_Like Firefox, GeckoView has three release channels: Stable, Beta, and Nightly. Browse the_ [Maven Repository](https://maven.mozilla.org/?prefix=maven2/org/mozilla/geckoview/) _to see currently available builds._

```
ext {
    geckoviewChannel = <channel>
    geckoviewVersion = <version>
}
```

Copy to clipboard

## [2\. Add Mozilla’s Maven repository](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#id3) [](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#add-mozillas-maven-repository "Link to this heading")

```
repositories {
    maven {
        url "https://maven.mozilla.org/maven2/"
    }
}
```

Copy to clipboard

## [3\. Java 17 required support](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#id4) [](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#java-17-required-support "Link to this heading")

As GeckoView uses some Java 17 APIs, it requires these compatibility flags:

```
compileOptions {
    sourceCompatibility JavaVersion.VERSION_17
    targetCompatibility JavaVersion.VERSION_17
}
```

Copy to clipboard

## [4\. Add GeckoView Implementations](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#id5) [](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#add-geckoview-implementations "Link to this heading")

```
dependencies {
    // ...
  implementation "org.mozilla.geckoview:geckoview-${geckoviewChannel}:${geckoviewVersion}"
}
```

Copy to clipboard

## [Add GeckoView to a Layout](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#id6) [](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#add-geckoview-to-a-layout "Link to this heading")

Inside a layout `.xml` file, add the following:

```
<org.mozilla.geckoview.GeckoView
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/geckoview"
    android:layout_width="fill_parent"
    android:layout_height="fill_parent" />
```

Copy to clipboard

## [Initialize GeckoView in an Activity](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#id7) [](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#initialize-geckoview-in-an-activity "Link to this heading")

**1\. Import the GeckoView classes inside an Activity:**

```
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoView;
```

Copy to clipboard

**2\. Create a \`\`static\`\` member variable to store the \`\`GeckoRuntime\`\` instance.**

```
private static GeckoRuntime sRuntime;
```

Copy to clipboard

**3\. In that activity’s**`onCreate` **function, add the following:**

```
GeckoView view = findViewById(R.id.geckoview);
GeckoSession session = new GeckoSession();

// Workaround for Bug 1758212
session.setContentDelegate(new GeckoSession.ContentDelegate() {});

if (sRuntime == null) {
  // GeckoRuntime can only be initialized once per process
  sRuntime = GeckoRuntime.create(this);
}

session.open(sRuntime);
view.setSession(session);
session.loadUri("about:buildconfig"); // Or any other URL...
```

Copy to clipboard

**4\. Set the** [windowSoftInputMode](https://developer.android.com/guide/topics/manifest/activity-element#wsoft) **to**`adjustResize` **for** [interactive-widget](https://drafts.csswg.org/css-viewport/#interactive-widget-section) **:**

```
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <activity android:name=".YourActivity"
              android:windowSoftInputMode="stateUnspecified|adjustResize" />
</manifest>
```

Copy to clipboard

## [You’re done](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#id8) [](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/geckoview-quick-start.html\#youre-done "Link to this heading")

Your application should now load and display a webpage inside of GeckoView.

To learn more about GeckoView’s capabilities, review GeckoView’s [JavaDoc](https://mozilla.github.io/geckoview/javadoc/mozilla-central/) or the [reference application](https://searchfox.org/firefox-main/source/mobile/android/geckoview_example).

|     |     |
| --- | --- |
|  |  |