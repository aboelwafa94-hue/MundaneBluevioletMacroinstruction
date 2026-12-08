Source: https://developer.android.com/reference/android/graphics/pdf/LoadParams
Title: LoadParams  |  API reference  |  Android Developers
Fetched: 2026-12-08T15:58:43.378Z

[Skip to main content](https://developer.android.com/reference/android/graphics/pdf/LoadParams#main-content)

[![Android Developers](https://www.gstatic.com/devrel-devsite/prod/vb4b03099cc75a4c275280b885e0c433ed42d1b2bf24a1b5034f63b17a1c1c826/android/images/lockup.png)](https://developer.android.com/)

`/`

Language

- [English](https://developer.android.com/reference/android/graphics/pdf/LoadParams)
- [Deutsch](https://developer.android.com/reference/android/graphics/pdf/LoadParams?hl=de)
- [Español – América Latina](https://developer.android.com/reference/android/graphics/pdf/LoadParams?hl=es-419)
- [Français](https://developer.android.com/reference/android/graphics/pdf/LoadParams?hl=fr)
- [Indonesia](https://developer.android.com/reference/android/graphics/pdf/LoadParams?hl=id)
- [Polski](https://developer.android.com/reference/android/graphics/pdf/LoadParams?hl=pl)
- [Português – Brasil](https://developer.android.com/reference/android/graphics/pdf/LoadParams?hl=pt-br)
- [Tiếng Việt](https://developer.android.com/reference/android/graphics/pdf/LoadParams?hl=vi)
- [中文 – 简体](https://developer.android.com/reference/android/graphics/pdf/LoadParams?hl=zh-cn)
- [日本語](https://developer.android.com/reference/android/graphics/pdf/LoadParams?hl=ja)
- [한국어](https://developer.android.com/reference/android/graphics/pdf/LoadParams?hl=ko)

[Android Studio](https://developer.android.com/studio)Sign in

- [API reference](https://developer.android.com/reference)

- On this page
- [Summary](https://developer.android.com/reference/android/graphics/pdf/LoadParams#summary)
  - [Nested classes](https://developer.android.com/reference/android/graphics/pdf/LoadParams#nested-classes)
  - [Public methods](https://developer.android.com/reference/android/graphics/pdf/LoadParams#public-methods)
  - [Inherited methods](https://developer.android.com/reference/android/graphics/pdf/LoadParams#inherited-methods)
- [Public methods](https://developer.android.com/reference/android/graphics/pdf/LoadParams#public-methods_1)
  - [getPassword](https://developer.android.com/reference/android/graphics/pdf/LoadParams#getPassword())

- [Android Developers](https://developer.android.com/)
- [Develop](https://developer.android.com/develop)
- [API reference](https://developer.android.com/reference)



Added in [S Extensions 13](https://developer.android.com/sdkExtensions)

Summary:

[Nested Classes](https://developer.android.com/reference/android/graphics/pdf/LoadParams#nestedclasses)


\| [Methods](https://developer.android.com/reference/android/graphics/pdf/LoadParams#pubmethods)


\| [Inherited Methods](https://developer.android.com/reference/android/graphics/pdf/LoadParams#inhmethods)

# LoadParams    Stay organized with collections      Save and categorize content based on your preferences.

* * *

[Kotlin](https://developer.android.com/reference/kotlin/android/graphics/pdf/LoadParams "View this page in Kotlin") \|Java

`
public

final

class
LoadParams
`

`

    extends Object

``

`

|     |     |
| --- | --- |
| [java.lang.Object](https://developer.android.com/reference/java/lang/Object) |
| ↳ | android.graphics.pdf.LoadParams |

* * *

Represents a set of parameters to load the PDF document.

## Summary

| ### Nested classes |
| --- |
| `<br>        class` | `LoadParams.Builder`<br>Builder for constructing `LoadParams`. |

| ### Public methods |
| --- |
| `<br>        String` | `<br>      getPassword()<br>`<br>Gets the password for the loaded document. |

| ### Inherited methods |
| --- |
| From class
`

          java.lang.Object

`

|     |     |
| --- | --- |
| `<br>        Object` | `<br>      clone()<br>`<br>Creates and returns a copy of this object. |
| `<br>        boolean` | `<br>      equals(Object obj)<br>`<br>Indicates whether some other object is "equal to" this one. |
| `<br>        void` | `<br>      finalize()<br>`<br>Called by the garbage collector on an object when garbage collection<br>determines that there are no more references to the object. |
| `<br>        final<br>        Class<?>` | `<br>      getClass()<br>`<br>Returns the runtime class of this `Object`. |
| `<br>        int` | `<br>      hashCode()<br>`<br>Returns a hash code value for the object. |
| `<br>        final<br>        void` | `<br>      notify()<br>`<br>Wakes up a single thread that is waiting on this object's<br>monitor. |
| `<br>        final<br>        void` | `<br>      notifyAll()<br>`<br>Wakes up all threads that are waiting on this object's monitor. |
| `<br>        String` | `<br>      toString()<br>`<br>Returns a string representation of the object. |
| `<br>        final<br>        void` | `<br>      wait(long timeoutMillis, int nanos)<br>`<br>Causes the current thread to wait until it is awakened, typically<br>by being _notified_ or _interrupted_, or until a<br>certain amount of real time has elapsed. |
| `<br>        final<br>        void` | `<br>      wait(long timeoutMillis)<br>`<br>Causes the current thread to wait until it is awakened, typically<br>by being _notified_ or _interrupted_, or until a<br>certain amount of real time has elapsed. |
| `<br>        final<br>        void` | `<br>      wait()<br>`<br>Causes the current thread to wait until it is awakened, typically<br>by being _notified_ or _interrupted_. | |

## Public methods

### getPassword


Added in [S Extensions 13](https://developer.android.com/sdkExtensions)

```
public String getPassword ()
```

Gets the password for the loaded document. Returns `null` if not set.

| Returns |
| --- |
| `String` | the password for the document. |

Content and code samples on this page are subject to the licenses described in the [Content License](https://developer.android.com/license). Java and OpenJDK are trademarks or registered trademarks of Oracle and/or its affiliates.

Last updated 2026-12-04 UTC.




\[\[\["Easy to understand","easyToUnderstand","thumb-up"\],\["Solved my problem","solvedMyProblem","thumb-up"\],\["Other","otherUp","thumb-up"\]\],\[\["Missing the information I need","missingTheInformationINeed","thumb-down"\],\["Too complicated / too many steps","tooComplicatedTooManySteps","thumb-down"\],\["Out of date","outOfDate","thumb-down"\],\["Samples / code issue","samplesCodeIssue","thumb-down"\],\["Other","otherDown","thumb-down"\]\],\["Last updated 2026-12-04 UTC."\],\[\],\[\]\]