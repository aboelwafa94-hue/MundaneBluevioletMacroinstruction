Source: https://developer.android.com/reference/android/graphics/pdf/PdfRenderer
Title: PdfRenderer  |  API reference  |  Android Developers
Fetched: 2026-12-08T15:58:22.733Z

[Skip to main content](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#main-content)

[![Android Developers](https://www.gstatic.com/devrel-devsite/prod/v120d3c4e276f271b79aaf2dcc89d85cd9db6e92c926faacb6ab914495e98c4d6/android/images/lockup.png)](https://developer.android.com/)

`/`

Language

- [English](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer)
- [Deutsch](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer?hl=de)
- [Español – América Latina](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer?hl=es-419)
- [Français](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer?hl=fr)
- [Indonesia](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer?hl=id)
- [Polski](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer?hl=pl)
- [Português – Brasil](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer?hl=pt-br)
- [Tiếng Việt](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer?hl=vi)
- [中文 – 简体](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer?hl=zh-cn)
- [日本語](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer?hl=ja)
- [한국어](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer?hl=ko)

[Android Studio](https://developer.android.com/studio)

[Sign in](https://developer.android.com/_d/signin?continue=https%3A%2F%2Fdeveloper.android.com%2Freference%2Fandroid%2Fgraphics%2Fpdf%2FPdfRenderer&prompt=select_account)

- [API reference](https://developer.android.com/reference)

- On this page
- [Print preview and print output](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#print-preview-and-print-output)
- [Summary](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#summary)
  - [Nested classes](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#nested-classes)
  - [Constants](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#constants)
  - [Public constructors](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#public-constructors)
  - [Public methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#public-methods)
  - [Protected methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#protected-methods)
  - [Inherited methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#inherited-methods)
- [Constants](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#constants_1)
  - [DOCUMENT\_LINEARIZED\_TYPE\_LINEARIZED](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#DOCUMENT_LINEARIZED_TYPE_LINEARIZED)
  - [DOCUMENT\_LINEARIZED\_TYPE\_NON\_LINEARIZED](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#DOCUMENT_LINEARIZED_TYPE_NON_LINEARIZED)
  - [PDF\_FORM\_TYPE\_ACRO\_FORM](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PDF_FORM_TYPE_ACRO_FORM)
  - [PDF\_FORM\_TYPE\_NONE](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PDF_FORM_TYPE_NONE)
  - [PDF\_FORM\_TYPE\_XFA\_FOREGROUND](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PDF_FORM_TYPE_XFA_FOREGROUND)
  - [PDF\_FORM\_TYPE\_XFA\_FULL](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PDF_FORM_TYPE_XFA_FULL)
- [Public constructors](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#public-constructors_1)
  - [PdfRenderer](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PdfRenderer(android.os.ParcelFileDescriptor))
  - [PdfRenderer](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PdfRenderer(android.os.ParcelFileDescriptor,%20android.graphics.pdf.LoadParams))
- [Public methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#public-methods_1)
  - [close](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#close())
  - [getDocumentLinearizationType](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#getDocumentLinearizationType())
  - [getPageCount](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#getPageCount())
  - [getPdfFormType](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#getPdfFormType())
  - [openPage](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#openPage(int))
  - [shouldScaleForPrinting](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#shouldScaleForPrinting())
  - [write](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#write(android.os.ParcelFileDescriptor,%20boolean))
- [Protected methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#protected-methods_1)
  - [finalize](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#finalize())

- [Android Developers](https://developer.android.com/)
- [Develop](https://developer.android.com/develop)
- [API reference](https://developer.android.com/reference)

Was this helpful?

- On this page
- [Print preview and print output](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#print-preview-and-print-output)
- [Summary](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#summary)
  - [Nested classes](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#nested-classes)
  - [Constants](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#constants)
  - [Public constructors](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#public-constructors)
  - [Public methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#public-methods)
  - [Protected methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#protected-methods)
  - [Inherited methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#inherited-methods)
- [Constants](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#constants_1)
  - [DOCUMENT\_LINEARIZED\_TYPE\_LINEARIZED](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#DOCUMENT_LINEARIZED_TYPE_LINEARIZED)
  - [DOCUMENT\_LINEARIZED\_TYPE\_NON\_LINEARIZED](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#DOCUMENT_LINEARIZED_TYPE_NON_LINEARIZED)
  - [PDF\_FORM\_TYPE\_ACRO\_FORM](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PDF_FORM_TYPE_ACRO_FORM)
  - [PDF\_FORM\_TYPE\_NONE](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PDF_FORM_TYPE_NONE)
  - [PDF\_FORM\_TYPE\_XFA\_FOREGROUND](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PDF_FORM_TYPE_XFA_FOREGROUND)
  - [PDF\_FORM\_TYPE\_XFA\_FULL](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PDF_FORM_TYPE_XFA_FULL)
- [Public constructors](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#public-constructors_1)
  - [PdfRenderer](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PdfRenderer(android.os.ParcelFileDescriptor))
  - [PdfRenderer](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#PdfRenderer(android.os.ParcelFileDescriptor,%20android.graphics.pdf.LoadParams))
- [Public methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#public-methods_1)
  - [close](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#close())
  - [getDocumentLinearizationType](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#getDocumentLinearizationType())
  - [getPageCount](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#getPageCount())
  - [getPdfFormType](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#getPdfFormType())
  - [openPage](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#openPage(int))
  - [shouldScaleForPrinting](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#shouldScaleForPrinting())
  - [write](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#write(android.os.ParcelFileDescriptor,%20boolean))
- [Protected methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#protected-methods_1)
  - [finalize](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#finalize())

Summary:

[Nested Classes](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#nestedclasses)


\| [Constants](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#constants)


\| [Ctors](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#pubctors)


\| [Methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#pubmethods)


\| [Protected Methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#promethods)


\| [Inherited Methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#inhmethods)

# PdfRenderer    Stay organized with collections      Save and categorize content based on your preferences.

* * *

[Kotlin](https://developer.android.com/reference/kotlin/android/graphics/pdf/PdfRenderer "View this page in Kotlin") \|Java

`
public

final

class
PdfRenderer
`

`

    extends Object

``

      implements

        AutoCloseable

`

|     |     |
| --- | --- |
| [java.lang.Object](https://developer.android.com/reference/java/lang/Object) |
| ↳ | android.graphics.pdf.PdfRenderer |

* * *

This class enables rendering a PDF document and selecting, searching, fast scrolling,
annotations, etc. from Android V. This class is thread safe and can be called by
multiple threads however only one thread will be executed at a time as the access is
synchronized by internal locking.

If you want to render a PDF, you create a renderer and for every page you want
to render, you open the page, render it, and close the page. After you are done
with rendering, you close the renderer. After the renderer is closed it should not
be used anymore. Note that the pages are rendered one by one, i.e. you can have
only a single page opened at any given time.

A typical use of the APIs to render a PDF looks like this:

```
// create a new renderer
PdfRenderer renderer = new PdfRenderer(getSeekableFileDescriptor());

// let us just render all pages
final int pageCount = renderer.getPageCount();
for (int i = 0; i < pageCount; i++) {
    Page page = renderer.openPage(i);

    // say we render for showing on the screen
    page.render(mBitmap, null, null, Page.RENDER_MODE_FOR_DISPLAY);

    // do stuff with the bitmap

    // close the page
    page.close();
}

// close the renderer
renderer.close();
```

### Print preview and print output

If you are using this class to rasterize a PDF for printing or show a print
preview, it is recommended that you respect the following contract in order
to provide a consistent user experience when seeing a preview and printing,
i.e. the user sees a preview that is the same as the printout.

- Respect the property whether the document would like to be scaled for printing
as per `shouldScaleForPrinting()`.

- When scaling a document for printing the aspect ratio should be preserved.

- Do not inset the content with any margins from the `PrintAttributes`
as the application is responsible to render it such that the margins are respected.

- If document page size is greater than the printed media size the content should
be anchored to the upper left corner of the page for left-to-right locales and
top right corner for right-to-left locales.


**See also:**

- `close()`

## Summary

| ### Nested classes |
| --- |
| `<br>        class` | `PdfRenderer.Page`<br>This class represents a PDF document page for rendering. |

| ### Constants |
| --- |
| `int` | `DOCUMENT_LINEARIZED_TYPE_LINEARIZED`<br>Represents a linearized PDF document. |
| `int` | `DOCUMENT_LINEARIZED_TYPE_NON_LINEARIZED`<br>Represents a non-linearized PDF document. |
| `int` | `PDF_FORM_TYPE_ACRO_FORM`<br>Represents a PDF with form fields specified using the AcroForm spec |
| `int` | `PDF_FORM_TYPE_NONE`<br>Represents a PDF without form fields |
| `int` | `PDF_FORM_TYPE_XFA_FOREGROUND`<br>Represents a PDF with form fields specified using the XFAF subset of the XFA spec |
| `int` | `PDF_FORM_TYPE_XFA_FULL`<br>Represents a PDF with form fields specified using the entire XFA spec |

| ### Public constructors |
| --- |
| `<br>      PdfRenderer(ParcelFileDescriptor fileDescriptor)<br>`<br>Creates a new instance. |
| `<br>      PdfRenderer(ParcelFileDescriptor fileDescriptor, LoadParams params)<br>`<br>Creates a new instance of PdfRenderer class. |

| ### Public methods |
| --- |
| `<br>        void` | `<br>      close()<br>`<br>Closes this renderer. |
| `<br>        int` | `<br>      getDocumentLinearizationType()<br>`<br>Gets the type of the PDF document. |
| `<br>        int` | `<br>      getPageCount()<br>`<br>Gets the number of pages in the document. |
| `<br>        int` | `<br>      getPdfFormType()<br>`<br>Returns the form type of the loaded PDF |
| `<br>        PdfRenderer.Page` | `<br>      openPage(int index)<br>`<br>Opens a page for rendering. |
| `<br>        boolean` | `<br>      shouldScaleForPrinting()<br>`<br>Gets whether the document prefers to be scaled for printing. |
| `<br>        void` | `<br>      write(ParcelFileDescriptor destination, boolean removePasswordProtection)<br>`<br>Saves the current state of the loaded PDF document to the given writable<br>`ParcelFileDescriptor`. |

| ### Protected methods |
| --- |
| `<br>        void` | `<br>      finalize()<br>`<br>Called by the garbage collector on an object when garbage collection<br>determines that there are no more references to the object. |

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
| From interface
`

          java.lang.AutoCloseable

`

|     |     |
| --- | --- |
| `<br>        abstract<br>        void` | `<br>      close()<br>`<br>Closes this resource, relinquishing any underlying resources. | |

## Constants

### DOCUMENT\_LINEARIZED\_TYPE\_LINEARIZED

```
public static final int DOCUMENT_LINEARIZED_TYPE_LINEARIZED
```

Represents a linearized PDF document.

Constant Value:

1
(0x00000001)



### DOCUMENT\_LINEARIZED\_TYPE\_NON\_LINEARIZED

```
public static final int DOCUMENT_LINEARIZED_TYPE_NON_LINEARIZED
```

Represents a non-linearized PDF document.

Constant Value:

0
(0x00000000)



### PDF\_FORM\_TYPE\_ACRO\_FORM

```
public static final int PDF_FORM_TYPE_ACRO_FORM
```

Represents a PDF with form fields specified using the AcroForm spec

Constant Value:

1
(0x00000001)



### PDF\_FORM\_TYPE\_NONE

```
public static final int PDF_FORM_TYPE_NONE
```

Represents a PDF without form fields

Constant Value:

0
(0x00000000)



### PDF\_FORM\_TYPE\_XFA\_FOREGROUND

```
public static final int PDF_FORM_TYPE_XFA_FOREGROUND
```

Represents a PDF with form fields specified using the XFAF subset of the XFA spec

Constant Value:

3
(0x00000003)



### PDF\_FORM\_TYPE\_XFA\_FULL

```
public static final int PDF_FORM_TYPE_XFA_FULL
```

Represents a PDF with form fields specified using the entire XFA spec

Constant Value:

2
(0x00000002)



## Public constructors

### PdfRenderer

```
public PdfRenderer (ParcelFileDescriptor fileDescriptor)
```

Creates a new instance.

**Note:** The provided file descriptor must be **seekable**,
i.e. its data being randomly accessed, e.g. pointing to a file.

**Note:** This class takes ownership of the passed in file descriptor
and is responsible for closing it when the renderer is closed.

If the file is from an untrusted source it is recommended to run the renderer in a separate,
isolated process with minimal permissions to limit the impact of security exploits.
**Note:** The constructor should be instantiated on the
`WorkerThread` as it can be long-running while loading the
document.

| Parameters |
| --- |
| `fileDescriptor` | `ParcelFileDescriptor`: Seekable file descriptor to read from.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IOException` | If an error occurs while reading the file. |
| `IllegalArgumentException` | If the `ParcelFileDescriptor` is not seekable. |
| `NullPointerException` | If the file descriptor is null. |
| `SecurityException` | If the file requires a password or<br> the security scheme is not supported. |

### PdfRenderer

```
public PdfRenderer (ParcelFileDescriptor fileDescriptor,
                LoadParams params)
```

Creates a new instance of PdfRenderer class.

**Note:** The provided file descriptor must be **seekable**,
i.e. its data being randomly accessed, e.g. pointing to a file. If the password passed in
`LoadParams` is incorrect, the
`PdfRenderer` will throw a `SecurityException`.

**Note:** This class takes ownership of the passed in file descriptor
and is responsible for closing it when the renderer is closed.

If the file is from an untrusted source it is recommended to run the renderer in a separate,
isolated process with minimal permissions to limit the impact of security exploits.
**Note:** The constructor should be instantiated on the
`WorkerThread` as it can be long-running while loading the document.

| Parameters |
| --- |
| `fileDescriptor` | `ParcelFileDescriptor`: Seekable file descriptor to read from.<br>This value cannot be `null`. |
| `params` | `LoadParams`: Instance of `LoadParams` specifying params for loading PDF<br> document.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IOException` | If an error occurs while reading the file. |
| `IllegalArgumentException` | If the `ParcelFileDescriptor` is not seekable. |
| `NullPointerException` | If the file descriptor or load params is null. |
| `SecurityException` | If the file requires a password or<br> the security scheme is not supported by the renderer. |

## Public methods

### close

```
public void close ()
```

Closes this renderer. You should not use this instance
after this method is called.

| Throws |
| --- |
| `IllegalStateException` | If `close()` is called before invoking this or if any<br> page is opened and not closed |

**See also:**

- `Page.close()`

### getDocumentLinearizationType

```
public int getDocumentLinearizationType ()
```

Gets the type of the PDF document.

| Returns |
| --- |
| `int` | The PDF document type.<br>Value is one of the following:<br>- `DOCUMENT_LINEARIZED_TYPE_NON_LINEARIZED`<br>- `DOCUMENT_LINEARIZED_TYPE_LINEARIZED` |

| Throws |
| --- |
| `IllegalStateException` | If `close()` is called before invoking this. |

### getPageCount

```
public int getPageCount ()
```

Gets the number of pages in the document.

| Returns |
| --- |
| `int` | The page count.<br>Value is 0 or greater |

| Throws |
| --- |
| `IllegalStateException` | If `close()` is called before invoking this. |

### getPdfFormType

```
public int getPdfFormType ()
```

Returns the form type of the loaded PDF

| Returns |
| --- |
| `int` | Value is one of the following:<br>- `PDF_FORM_TYPE_NONE`<br>- `PDF_FORM_TYPE_ACRO_FORM`<br>- `PDF_FORM_TYPE_XFA_FULL`<br>- `PDF_FORM_TYPE_XFA_FOREGROUND` |

| Throws |
| --- |
| `IllegalArgumentException` | if an unexpected PDF form type is returned |
| `IllegalStateException` | if the renderer is closed |

### openPage

```
public PdfRenderer.Page openPage (int index)
```

Opens a page for rendering.

| Parameters |
| --- |
| `index` | `int`: The page index to open, starting from index 0.<br>Value is 0 or greater |

| Returns |
| --- |
| `PdfRenderer.Page` | A page that can be rendered.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IllegalArgumentException` | If the page number is less than 0 or greater than or equal<br> to the total page count. |
| `IllegalStateException` | If `close()` is called before invoking this. |

**See also:**

- `Page.close()`

### shouldScaleForPrinting

```
public boolean shouldScaleForPrinting ()
```

Gets whether the document prefers to be scaled for printing.
You should take this info account if the document is rendered
for printing and the target media size differs from the page
size.

| Returns |
| --- |
| `boolean` | If to scale the document. |

| Throws |
| --- |
| `IllegalStateException` | If `close()` is called before invoking this. |

### write

```
public void write (ParcelFileDescriptor destination,
                boolean removePasswordProtection)
```

Saves the current state of the loaded PDF document to the given writable
`ParcelFileDescriptor`. If the document is password-protected then setting
`removePasswordProtection` removes the protection before saving. The PDF document
should already be decrypted with the correct password before writing. Useful for printing or
sharing.
**Note:** This method closes the provided file descriptor.

| Parameters |
| --- |
| `destination` | `ParcelFileDescriptor`: The writable `ParcelFileDescriptor`<br>This value cannot be `null`. |
| `removePasswordProtection` | `boolean`: If true, removes password protection from the PDF before<br> saving. |

| Throws |
| --- |
| `IOException` | If there's a write error, or if 'removePasswordSecurity' is<br> `true` but the document remains encrypted. |
| `IllegalStateException` | If `close()` is called before invoking this. |

## Protected methods

### finalize

```
protected void finalize ()
```

Called by the garbage collector on an object when garbage collection
determines that there are no more references to the object.
A subclass overrides the `finalize` method to dispose of
system resources or to perform other cleanup.

The general contract of `finalize` is that it is invoked
if and when the Java virtual
machine has determined that there is no longer any
means by which this object can be accessed by any thread that has
not yet died, except as a result of an action taken by the
finalization of some other object or class which is ready to be
finalized. The `finalize` method may take any action, including
making this object available again to other threads; the usual purpose
of `finalize`, however, is to perform cleanup actions before
the object is irrevocably discarded. For example, the finalize method
for an object that represents an input/output connection might perform
explicit I/O transactions to break the connection before the object is
permanently discarded.

The `finalize` method of class `Object` performs no
special action; it simply returns normally. Subclasses of
`Object` may override this definition.

The Java programming language does not guarantee which thread will
invoke the `finalize` method for any given object. It is
guaranteed, however, that the thread that invokes finalize will not
be holding any user-visible synchronization locks when finalize is
invoked. If an uncaught exception is thrown by the finalize method,
the exception is ignored and finalization of that object terminates.

After the `finalize` method has been invoked for an object, no
further action is taken until the Java virtual machine has again
determined that there is no longer any means by which this object can
be accessed by any thread that has not yet died, including possible
actions by other objects or classes which are ready to be finalized,
at which point the object may be discarded.

The `finalize` method is never invoked more than once by a Java
virtual machine for any given object.

Any exception thrown by the `finalize` method causes
the finalization of this object to be halted, but is otherwise
ignored.

| Throws |
| --- |
| `Throwable` |  |

Was this helpful?

No recommendations at this time.

Try [signing in](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer#) to your Google account.

Content and code samples on this page are subject to the licenses described in the [Content License](https://developer.android.com/license). Java and OpenJDK are trademarks or registered trademarks of Oracle and/or its affiliates.

Last updated 2026-12-04 UTC.




\[\[\["Easy to understand","easyToUnderstand","thumb-up"\],\["Solved my problem","solvedMyProblem","thumb-up"\],\["Other","otherUp","thumb-up"\]\],\[\["Missing the information I need","missingTheInformationINeed","thumb-down"\],\["Too complicated / too many steps","tooComplicatedTooManySteps","thumb-down"\],\["Out of date","outOfDate","thumb-down"\],\["Samples / code issue","samplesCodeIssue","thumb-down"\],\["Other","otherDown","thumb-down"\]\],\["Last updated 2026-12-04 UTC."\],\[\],\[\]\]