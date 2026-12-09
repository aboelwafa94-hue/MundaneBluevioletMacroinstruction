Source: https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html
Title: Using with Android - MuPDF 1.28.7
Fetched: 2026-12-08T15:57:51.804Z

ContentsMenuExpandLight modeDark modeAuto light/dark, in light modeAuto light/dark, in dark mode[Skip to content](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html#furo-main-content)

[Back to top](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html#)

# Using with Android [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#using-with-android "Link to this heading")

## Introduction [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#introduction "Link to this heading")

This document outlines the steps necessary to use the MuPDF Android Library in various ways.

First, we show you how to embed MuPDF in your app. Then, we explain how to
customize the viewer if you need to change how it looks or behaves. Finally, we
tell you where to go if you need to do work on the library itself.

Embedding the viewer in your app provides an activity that you can start to
view PDF documents from within your app. This should be enough for most use
cases.

## Acquire a valid license [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#acquire-a-valid-license "Link to this heading")

### Open Source license [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#open-source-license "Link to this heading")

If your software is open source, you may use MuPDF under the terms of the
[GNU Affero General Public License](https://www.gnu.org/licenses/agpl-3.0.html).

This means that _all of the source code_ for your _complete_ app must be
released under a compatible open source license!

It also means that you may _not_ use any proprietary closed source libraries or
components in your app. This includes (but is not limited to):

- Google Play Services

- Google Mobile Services

- AdMob by Google

- Crashlytics

- Answers

- _etc._


Just because a library ships with Android or is made by Google does _not_ make it AGPL compatible!

If you cannot or do not want to comply with these restrictions, you **must** acquire a commercial license instead.

### Commercial license [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#commercial-license "Link to this heading")

If your software is not open source, Artifex Software can sell you a license to use MuPDF in closed source software.

Fill out the
[MuPDF product inquiry form](https://artifex.com/contact/mupdf-inquiry.php?utm_source=rtd-mupdf&utm_medium=rtd&utm_content=inline-link)
for commercial licensing terms and pricing.

## Add the MuPDF Library to your project [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#add-the-mupdf-library-to-your-project "Link to this heading")

The MuPDF library uses the Gradle build system.
In order to include MuPDF in your app, you also need to use Gradle.
The Eclipse and Ant build systems are not supported.

The MuPDF library needs Android version 4.1 or newer.
Make sure that the `minSdkVersion` in your app’s `build.gradle` is at least 16.

```
android {
	defaultConfig {
		minSdkVersion 16
		...
	}
	...
}
```

The MuPDF library can be retrieved as a pre-built artifact from our Maven repository.
In your project’s top `build.gradle`, add the line to the repositories section:

```
allprojects {
	repositories {
		jcenter()
			maven { url 'http://maven.ghostscript.com' }
		...
	}
}
```

Then add the MuPDF viewer library to your app’s dependencies.
In your app’s `build.gradle`, add the line to the dependencies section:

```
dependencies {
	api 'com.artifex.mupdf:viewer:1.15.+'
	...
}
```

## Invoke the document viewer activity [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#invoke-the-document-viewer-activity "Link to this heading")

Once this has been done, you have access to the MuPDF viewer activity.
You can now open a document viewing activity by launching an `Intent`,
passing the URI of the document you wish to view.

```
import com.artifex.mupdf.viewer.DocumentActivity;

public void startMuPDFActivity(Uri documentUri) {
	Intent intent = new Intent(this, DocumentActivity.class);
	intent.setAction(Intent.ACTION_VIEW);
	intent.setData(documentUri);
	startActivity(intent);
}
```

## How to customize the viewer [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#how-to-customize-the-viewer "Link to this heading")

If you’ve already tried embedding the viewer in your app, but are unhappy with some
aspect of the look or behavior and want to modify it in some way, this section should
point you in the right direction.

### Decide which viewer to base your customizations on [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#decide-which-viewer-to-base-your-customizations-on "Link to this heading")

In order to customize the viewer UI, you will need to modify the existing Android viewer activity.
There are two separate code bases you can start with:

- `mupdf-android-viewer`
The main viewer app. This code is difficult to work with, but has the most
features and pre-renders neighboring pages into a page cache for faster page
turning performance.

- `mupdf-android-viewer-mini`
This is a minimalist viewer which has fewer features but is designed to be
easy to understand and modify. It does not (currently) have high-resolution
zooming, and it does not use the swipe gesture to flip pages (it requires the
user to tap on the side of the screen to flip pages).


If all you want to do is brand the UI with your own colors and icons, you are
welcome to use whichever code base you prefer. However, if you want to do
extensive modifications, we suggest you base your code on the mini viewer.

### Check out the chosen project [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#check-out-the-chosen-project "Link to this heading")

When you have decided which project to base your modifications on, you should check out
the corresponding git repository:

```
$ git clone git://git.ghostscript.com/mupdf-android-viewer.git
$ git clone git://git.ghostscript.com/mupdf-android-viewer-mini.git
```

Inside the checked out project you will find two modules: `app` and `lib`.
The `app` module is a file chooser activity that lets the user open files from the external storage.
The `lib` module is the viewer activity, which provides the `com.artifex.mupdf:viewer`
package that you’re already using.

The `lib` module is the one you want; ignore everything else in this project.

### Copy the viewer library module into your project [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#copy-the-viewer-library-module-into-your-project "Link to this heading")

Copy the ‘lib’ directory to your project, renaming it to something appropriate.
The following instructions assume you called the directory ‘mupdf-lib’.

Don’t forget to include the module in the `settings.gradle` file:

```
include ':app'
include ':mupdf-lib'
...
```

You’ll also want to change your app’s dependencies to now depend on your local
copy rather than the official MuPDF viewer package. In your app `build.gradle`:

```
dependencies {
	api project(':mupdf-lib')
	...
}
```

The `lib` module depends on the JNI library `com.artifex.mupdf:fitz`, so do
_not_ remove the Maven repository from your top `build.gradle`.

### Edit the viewer activity [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#edit-the-viewer-activity "Link to this heading")

If all has gone well, you can now build your project with the local viewer library,
and access the MuPDF viewer activity just as you used to.

You’re now free to customize the resources in `mupdf-lib/src/main/res` and behavior in
`mupdf-lib/src/main/java` as you desire.

## Working on the MuPDF Library [¶](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html\#working-on-the-mupdf-library "Link to this heading")

If you want to work on the library itself, rather than just use it, you will need
to check out the following git repositories.

- `mupdf.git`
This repository contains the low-level “fitz” C library and the JNI bindings.

- `mupdf-android-fitz.git`
This repository contains an Android project to build the C library and JNI bindings.
It uses `mupdf.git` as a Git submodule.

- `mupdf-android-viewer.git`
This repository contains the Android viewer library and app.
It uses `mupdf-android-fitz.git` as either a Maven artifact or Git submodule.

- `mupdf-android-viewer-mini.git`
This repository contains the minimalist Android viewer library and app.
It uses `mupdf-android-fitz.git` as either a Maven artifact or Git submodule.


These repositories are set up with Git submodules. If you’re a Git expert,
you can clone one of the viewer repositories recursively and get the fitz
and mupdf git repositories all at once.

If you only want to work with one of the viewer repositories, you can clone it
non-recursively and use the Maven artifact for the JNI bindings library and not
worry about the `mupdf.git` and `mupdf-android-fitz.git` repositories.

Versions**[latest](https://mupdf.readthedocs.io/en/latest/guide/using-with-android.html)**[1.28.7](https://mupdf.readthedocs.io/en/1.28.7/guide/using-with-android.html)[1.28.6](https://mupdf.readthedocs.io/en/1.28.6/guide/using-with-android.html)[1.28.5](https://mupdf.readthedocs.io/en/1.28.5/guide/using-with-android.html)[1.28.4](https://mupdf.readthedocs.io/en/1.28.4/guide/using-with-android.html)[1.28.3](https://mupdf.readthedocs.io/en/1.28.3/guide/using-with-android.html)[1.28.2](https://mupdf.readthedocs.io/en/1.28.2/guide/using-with-android.html)[1.28.1](https://mupdf.readthedocs.io/en/1.28.1/guide/using-with-android.html)[1.28.0](https://mupdf.readthedocs.io/en/1.28.0/guide/using-with-android.html)[1.27.2](https://mupdf.readthedocs.io/en/1.27.2/guide/using-with-android.html)[1.27.1](https://mupdf.readthedocs.io/en/1.27.1/guide/using-with-android.html)[1.27.0](https://mupdf.readthedocs.io/en/1.27.0/guide/using-with-android.html)On Read the Docs[Project Home](https://app.readthedocs.org/projects/mupdf/?utm_source=mupdf&utm_content=flyout)[Builds](https://app.readthedocs.org/projects/mupdf/builds/?utm_source=mupdf&utm_content=flyout)Search

* * *

[Addons documentation](https://docs.readthedocs.io/page/addons.html?utm_source=mupdf&utm_content=flyout) ― Hosted by
[Read the Docs](https://about.readthedocs.com/?utm_source=mupdf&utm_content=flyout)