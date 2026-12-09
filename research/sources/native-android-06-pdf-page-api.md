Source: https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page
Title: PdfRenderer.Page  |  API reference  |  Android Developers
Fetched: 2026-12-08T15:58:14.098Z

[Skip to main content](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#main-content)

[![Android Developers](https://www.gstatic.com/devrel-devsite/prod/v120d3c4e276f271b79aaf2dcc89d85cd9db6e92c926faacb6ab914495e98c4d6/android/images/lockup.png)](https://developer.android.com/)

`/`

Language

- [English](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page)
- [Deutsch](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page?hl=de)
- [Español – América Latina](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page?hl=es-419)
- [Français](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page?hl=fr)
- [Indonesia](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page?hl=id)
- [Polski](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page?hl=pl)
- [Português – Brasil](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page?hl=pt-br)
- [Tiếng Việt](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page?hl=vi)
- [中文 – 简体](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page?hl=zh-cn)
- [日本語](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page?hl=ja)
- [한국어](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page?hl=ko)

[Android Studio](https://developer.android.com/studio)

[Sign in](https://developer.android.com/_d/signin?continue=https%3A%2F%2Fdeveloper.android.com%2Freference%2Fandroid%2Fgraphics%2Fpdf%2FPdfRenderer.Page&prompt=select_account)

- [API reference](https://developer.android.com/reference)

- On this page
- [Summary](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#summary)
  - [Constants](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#constants)
  - [Public methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#public-methods)
  - [Protected methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#protected-methods)
  - [Inherited methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#inherited-methods)
- [Constants](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#constants_1)
  - [RENDER\_MODE\_FOR\_DISPLAY](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#RENDER_MODE_FOR_DISPLAY)
  - [RENDER\_MODE\_FOR\_PRINT](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#RENDER_MODE_FOR_PRINT)
- [Public methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#public-methods_1)
  - [addPageAnnotation](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#addPageAnnotation(android.graphics.pdf.component.PdfAnnotation))
  - [addPageObject](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#addPageObject(android.graphics.pdf.component.PdfPageObject))
  - [applyEdit](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#applyEdit(android.graphics.pdf.models.FormEditRecord))
  - [close](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#close())
  - [getFormWidgetInfoAtIndex](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getFormWidgetInfoAtIndex(int))
  - [getFormWidgetInfoAtPosition](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getFormWidgetInfoAtPosition(int,%20int))
  - [getFormWidgetInfos](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getFormWidgetInfos())
  - [getFormWidgetInfos](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getFormWidgetInfos(int[]))
  - [getGotoLinks](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getGotoLinks())
  - [getHeight](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getHeight())
  - [getImageContents](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getImageContents())
  - [getIndex](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getIndex())
  - [getLinkContents](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getLinkContents())
  - [getPageAnnotations](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getPageAnnotations())
  - [getPageObjects](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getPageObjects())
  - [getTextContents](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getTextContents())
  - [getTopPageObjectAtPosition](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getTopPageObjectAtPosition(android.graphics.PointF,%20int[]))
  - [getWidth](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getWidth())
  - [removePageAnnotation](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#removePageAnnotation(int))
  - [removePageObject](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#removePageObject(int))
  - [render](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#render(android.graphics.Bitmap,%20android.graphics.Rect,%20android.graphics.Matrix,%20android.graphics.pdf.RenderParams))
  - [render](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#render(android.graphics.Bitmap,%20android.graphics.Rect,%20android.graphics.Matrix,%20int))
  - [searchText](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#searchText(java.lang.String))
  - [selectContent](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#selectContent(android.graphics.pdf.models.selection.SelectionBoundary,%20android.graphics.pdf.models.selection.SelectionBoundary))
  - [updatePageAnnotation](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#updatePageAnnotation(int,%20android.graphics.pdf.component.PdfAnnotation))
  - [updatePageObject](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#updatePageObject(int,%20android.graphics.pdf.component.PdfPageObject))
- [Protected methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#protected-methods_1)
  - [finalize](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#finalize())

- [Android Developers](https://developer.android.com/)
- [Develop](https://developer.android.com/develop)
- [API reference](https://developer.android.com/reference)

- On this page
- [Summary](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#summary)
  - [Constants](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#constants)
  - [Public methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#public-methods)
  - [Protected methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#protected-methods)
  - [Inherited methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#inherited-methods)
- [Constants](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#constants_1)
  - [RENDER\_MODE\_FOR\_DISPLAY](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#RENDER_MODE_FOR_DISPLAY)
  - [RENDER\_MODE\_FOR\_PRINT](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#RENDER_MODE_FOR_PRINT)
- [Public methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#public-methods_1)
  - [addPageAnnotation](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#addPageAnnotation(android.graphics.pdf.component.PdfAnnotation))
  - [addPageObject](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#addPageObject(android.graphics.pdf.component.PdfPageObject))
  - [applyEdit](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#applyEdit(android.graphics.pdf.models.FormEditRecord))
  - [close](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#close())
  - [getFormWidgetInfoAtIndex](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getFormWidgetInfoAtIndex(int))
  - [getFormWidgetInfoAtPosition](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getFormWidgetInfoAtPosition(int,%20int))
  - [getFormWidgetInfos](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getFormWidgetInfos())
  - [getFormWidgetInfos](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getFormWidgetInfos(int[]))
  - [getGotoLinks](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getGotoLinks())
  - [getHeight](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getHeight())
  - [getImageContents](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getImageContents())
  - [getIndex](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getIndex())
  - [getLinkContents](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getLinkContents())
  - [getPageAnnotations](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getPageAnnotations())
  - [getPageObjects](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getPageObjects())
  - [getTextContents](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getTextContents())
  - [getTopPageObjectAtPosition](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getTopPageObjectAtPosition(android.graphics.PointF,%20int[]))
  - [getWidth](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#getWidth())
  - [removePageAnnotation](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#removePageAnnotation(int))
  - [removePageObject](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#removePageObject(int))
  - [render](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#render(android.graphics.Bitmap,%20android.graphics.Rect,%20android.graphics.Matrix,%20android.graphics.pdf.RenderParams))
  - [render](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#render(android.graphics.Bitmap,%20android.graphics.Rect,%20android.graphics.Matrix,%20int))
  - [searchText](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#searchText(java.lang.String))
  - [selectContent](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#selectContent(android.graphics.pdf.models.selection.SelectionBoundary,%20android.graphics.pdf.models.selection.SelectionBoundary))
  - [updatePageAnnotation](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#updatePageAnnotation(int,%20android.graphics.pdf.component.PdfAnnotation))
  - [updatePageObject](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#updatePageObject(int,%20android.graphics.pdf.component.PdfPageObject))
- [Protected methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#protected-methods_1)
  - [finalize](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#finalize())

Summary:

[Constants](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#constants)


\| [Methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#pubmethods)


\| [Protected Methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#promethods)


\| [Inherited Methods](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#inhmethods)

# PdfRenderer.Page    Stay organized with collections      Save and categorize content based on your preferences.

* * *

[Kotlin](https://developer.android.com/reference/kotlin/android/graphics/pdf/PdfRenderer.Page "View this page in Kotlin") \|Java

`
public

final

class
PdfRenderer.Page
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
| ↳ | android.graphics.pdf.PdfRenderer.Page |

* * *

This class represents a PDF document page for rendering.

## Summary

| ### Constants |
| --- |
| `int` | `RENDER_MODE_FOR_DISPLAY`<br>Mode to render the content for display on a screen. |
| `int` | `RENDER_MODE_FOR_PRINT`<br>Mode to render the content for printing. |

| ### Public methods |
| --- |
| `<br>        int` | `<br>      addPageAnnotation(PdfAnnotation annotation)<br>`<br>Adds the given annotation to the page. |
| `<br>        int` | `<br>      addPageObject(PdfPageObject pageObject)<br>`<br>Adds the given `PdfPageObject` to the page. |
| `<br>        List<Rect>` | `<br>      applyEdit(FormEditRecord editRecord)<br>`<br>Applies a `FormEditRecord` to the PDF. |
| `<br>        void` | `<br>      close()<br>`<br>Closes this page. |
| `<br>        FormWidgetInfo` | `<br>      getFormWidgetInfoAtIndex(int widgetIndex)<br>`<br>Returns information about the widget with `widgetIndex`. |
| `<br>        FormWidgetInfo` | `<br>      getFormWidgetInfoAtPosition(int x, int y)<br>`<br>Returns information about the widget at the given point. |
| `<br>        List<FormWidgetInfo>` | `<br>      getFormWidgetInfos()<br>`<br>Returns information about all form widgets on the page, or an empty list if there are no<br>form widgets on the page. |
| `<br>        List<FormWidgetInfo>` | `<br>      getFormWidgetInfos(int[] types)<br>`<br>Returns information about all form widgets of the specified types on the page, or an<br>empty list if there are no form widgets of the specified types on the page. |
| `<br>        List<PdfPageGotoLinkContent>` | `<br>      getGotoLinks()<br>`<br>Gets bookmarks and goto links present on the page of a pdf document. |
| `<br>        int` | `<br>      getHeight()<br>`<br>Returns the height of the `PdfRenderer.Page` object in points (1/72"). |
| `<br>        List<PdfPageImageContent>` | `<br>      getImageContents()<br>`<br>Return list of `PdfPageImageContent` found on the page, ordered left to right<br>and top to bottom. |
| `<br>        int` | `<br>      getIndex()<br>`<br>Gets the page index. |
| `<br>        List<PdfPageLinkContent>` | `<br>      getLinkContents()<br>`<br>Get the bounds and URLs of all the links on the page. |
| `<br>        List<Pair<Integer, PdfAnnotation>>` | `<br>      getPageAnnotations()<br>`<br>Returns a list of pairs, where each pair consists of a supported `PdfAnnotation`<br>and its corresponding ID on the specified page. |
| `<br>        List<Pair<Integer, PdfPageObject>>` | `<br>      getPageObjects()<br>`<br>Returns `List` of `Pair` objects, where each pair contains:<br>\- An `Integer` representing the object ID, which is required for<br>`updatePageObject(int,PdfPageObject)` and `removePageObject(int)`. |
| `<br>        List<PdfPageTextContent>` | `<br>      getTextContents()<br>`<br>Return list of `PdfPageTextContent` found on the page, ordered left to right<br>and top to bottom. |
| `<br>        Pair<Integer, PdfPageObject>` | `<br>      getTopPageObjectAtPosition(PointF point, int[] types)<br>`<br>Retrieves the top-most page object at a specified position. |
| `<br>        int` | `<br>      getWidth()<br>`<br>Returns the width of the `PdfRenderer.Page` object in points (1/72"). |
| `<br>        void` | `<br>      removePageAnnotation(int annotationId)<br>`<br>Removes the annotation with the specified id. |
| `<br>        void` | `<br>      removePageObject(int objectId)<br>`<br>Removes the `PdfPageObject` with the specified ID. |
| `<br>        void` | `<br>      render(Bitmap destination, Rect destClip, Matrix transform, RenderParams params)<br>`<br>Renders a page to a bitmap. |
| `<br>        void` | `<br>      render(Bitmap destination, Rect destClip, Matrix transform, int renderMode)<br>`<br>Renders a page to a bitmap. |
| `<br>        List<PageMatchBounds>` | `<br>      searchText(String query)<br>`<br>Search for the given string on the page and returns the bounds of all the matches. |
| `<br>        PageSelection` | `<br>      selectContent(SelectionBoundary start, SelectionBoundary stop)<br>`<br>Return a `PageSelection` which represents the selected content that spans between<br>the two boundaries. |
| `<br>        boolean` | `<br>      updatePageAnnotation(int annotationId, PdfAnnotation annotation)<br>`<br>Update the given `PdfAnnotation` to the page. |
| `<br>        boolean` | `<br>      updatePageObject(int objectId, PdfPageObject pageObject)<br>`<br>Update the given `PdfPageObject` to the page. |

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

### RENDER\_MODE\_FOR\_DISPLAY

```
public static final int RENDER_MODE_FOR_DISPLAY
```

Mode to render the content for display on a screen.

Constant Value:

1
(0x00000001)



### RENDER\_MODE\_FOR\_PRINT

```
public static final int RENDER_MODE_FOR_PRINT
```

Mode to render the content for printing.

Constant Value:

2
(0x00000002)



## Public methods

### addPageAnnotation

```
public int addPageAnnotation (PdfAnnotation annotation)
```

Adds the given annotation to the page. The annotation should be of supported type.
See `PdfAnnotationType` for the supported types

`PdfRenderer.write` needs to be called to get the updated PDF stream
after calling this method. `PdfRenderer.Page` instance can be closed before
calling `PdfRenderer.write`.

| Parameters |
| --- |
| `annotation` | `PdfAnnotation`: the `PdfAnnotation` object to add.<br>This value cannot be `null`. |

| Returns |
| --- |
| `int` | id of the added annotation, or -1 if the annotation cannot be added. The id is<br>guaranteed to be non-negative if the annotation is added successfully.<br>Value is -1 or greater |

| Throws |
| --- |
| `IllegalArgumentException` | if the provided annotation is of unsupported<br> type i.e.- `PdfAnnotationType.UNKNOWN` or if<br> the add operation failed. |
| `IllegalStateException` | if `PdfRenderer` or `PdfRenderer.Page`<br> is closed before invocation. |

### addPageObject

```
public int addPageObject (PdfPageObject pageObject)
```

Adds the given `PdfPageObject` to the page.

`PdfRenderer.write` needs to be called to get the updated PDF stream after calling
this method. `PdfRenderer.Page` instance can be closed before calling
`PdfRenderer.write`.

| Parameters |
| --- |
| `pageObject` | `PdfPageObject`: the `PdfPageObject` object to add.<br>This value cannot be `null`. |

| Returns |
| --- |
| `int` | id of the added page object, or -1 if the page object cannot be added. The<br>id is guaranteed to be non-negative if the page object is added successfully. |

| Throws |
| --- |
| `IllegalArgumentException` | if the provided `PdfPageObject` is of<br> unsupported type i.e. `PdfPageObjectType.UNKNOWN`<br> or if the add operation failed. |
| `IllegalStateException` | if the `PdfRenderer.Page` is closed before<br> invocation. |

### applyEdit

```
public List<Rect> applyEdit (FormEditRecord editRecord)
```

Applies a `FormEditRecord` to the PDF.

Apps must call `render(Bitmap,Rect,Matrix,RenderParams)` to render new
bitmaps for the corresponding areas of the page.

For click type `FormEditRecord`s, performs a click on `FormEditRecord.getClickPoint()`

For set text type `FormEditRecord`s, sets the text value of the form widget.

For set indices type `FormEditRecord`s, sets the `FormEditRecord.getSelectedIndices()` as selected and all others as unselected for the
form widget indicated by the record.

| Parameters |
| --- |
| `editRecord` | `FormEditRecord`: the `FormEditRecord` to be applied.<br>This value cannot be `null`. |

| Returns |
| --- |
| `List<Rect>` | Rectangular areas of the page bitmap that have been invalidated by this action.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IllegalArgumentException` | if the provided `FormEditRecord` cannot be<br> applied to the widget indicated by the index, or if the<br> index does not correspond to a widget on the page. |
| `IllegalStateException` | If the document is already closed. |
| `IllegalStateException` | If the page is already closed. |

### close

```
public void close ()
```

Closes this page.

**See also:**

- `PdfRenderer.openPage(int)`

### getFormWidgetInfoAtIndex

```
public FormWidgetInfo getFormWidgetInfoAtIndex (int widgetIndex)
```

Returns information about the widget with `widgetIndex`.

| Parameters |
| --- |
| `widgetIndex` | `int`: the index of the widget within the page's widget annotations array in<br> the PDF document, available on results of previous calls to `getFormWidgetInfos(int[])` or<br> `getFormWidgetInfoAtPosition(int, int)` via<br> `FormWidgetInfo.getWidgetIndex()`.<br>Value is 0 or greater |

| Returns |
| --- |
| `FormWidgetInfo` | This value cannot be `null`. |

| Throws |
| --- |
| `IllegalArgumentException` | if there is no form widget at the provided index. |
| `IllegalStateException` | if the renderer or page is closed |

### getFormWidgetInfoAtPosition

```
public FormWidgetInfo getFormWidgetInfoAtPosition (int x,
                int y)
```

Returns information about the widget at the given point.

| Parameters |
| --- |
| `x` | `int`: the x position of the widget on the page, in points |
| `y` | `int`: the y position of the widget on the page, in points |

| Returns |
| --- |
| `FormWidgetInfo` | This value cannot be `null`. |

| Throws |
| --- |
| `IllegalArgumentException` | if there is no form widget at the provided position. |
| `IllegalStateException` | if the renderer or page is closed |

### getFormWidgetInfos

```
public List<FormWidgetInfo> getFormWidgetInfos ()
```

Returns information about all form widgets on the page, or an empty list if there are no
form widgets on the page.

| Returns |
| --- |
| `List<FormWidgetInfo>` | This value cannot be `null`. |

| Throws |
| --- |
| `IllegalStateException` | if the renderer or page is closed |

### getFormWidgetInfos

```
public List<FormWidgetInfo> getFormWidgetInfos (int[] types)
```

Returns information about all form widgets of the specified types on the page, or an
empty list if there are no form widgets of the specified types on the page.

| Parameters |
| --- |
| `types` | `int`: the types of form widgets to return, or an empty array to return all widgets.<br>This value cannot be `null`. |

| Returns |
| --- |
| `List<FormWidgetInfo>` | This value cannot be `null`. |

| Throws |
| --- |
| `IllegalStateException` | if the renderer or page is closed |

### getGotoLinks

```
public List<PdfPageGotoLinkContent> getGotoLinks ()
```

Gets bookmarks and goto links present on the page of a pdf document. Goto Links
are the internal navigation links which directs the user to different location
within the same document.

| Returns |
| --- |
| `List<PdfPageGotoLinkContent>` | list of all goto links `PdfPageGotoLinkContent` on a page, ordered<br>left to right and top to bottom.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IllegalStateException` | If the document/page is closed before invocation. |

### getHeight

```
public int getHeight ()
```

Returns the height of the `PdfRenderer.Page` object in points (1/72"). It is
not guaranteed that all pages will have the same height and the viewport should be
resized to the page height.

| Returns |
| --- |
| `int` | height of the page.<br>Value is 0 or greater |

| Throws |
| --- |
| `IllegalStateException` | If the document/page is closed before invocation. |

### getImageContents

```
public List<PdfPageImageContent> getImageContents ()
```

Return list of `PdfPageImageContent` found on the page, ordered left to right
and top to bottom. It contains all the content associated with images found on the
page including alt text. The list will be empty if there are no results found.
Currently, localisation does not have any impact on the order in which
`PdfPageImageContent` is returned.

| Returns |
| --- |
| `List<PdfPageImageContent>` | list of image content found on the page.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IllegalStateException` | If the document/page is closed before invocation. |

### getIndex

```
public int getIndex ()
```

Gets the page index.

| Returns |
| --- |
| `int` | The index.<br>Value is 0 or greater |

### getLinkContents

```
public List<PdfPageLinkContent> getLinkContents ()
```

Get the bounds and URLs of all the links on the page.

| Returns |
| --- |
| `List<PdfPageLinkContent>` | list of all links on the page.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IllegalStateException` | If the document/page is closed before invocation. |

### getPageAnnotations

```
public List<Pair<Integer, PdfAnnotation>> getPageAnnotations ()
```

Returns a list of pairs, where each pair consists of a supported `PdfAnnotation`
and its corresponding ID on the specified page. ID of the annotation will be required for
`updatePageAnnotation(int,PdfAnnotation)` and `removePageAnnotation(int)`
and will remain same without mutate operations.

The returned list will be empty if no supported annotations are present on the page,
even if the page contains other annotation types. Refer to `PdfAnnotationType` for
the supported annotation types.

| Returns |
| --- |
| `List<Pair<Integer, PdfAnnotation>>` | A list of pairs representing the supported annotations and their ids on the page.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IllegalStateException` | if `PdfRenderer` or<br> `PdfRenderer.Page` is closed before<br> invocation. |

### getPageObjects

```
public List<Pair<Integer, PdfPageObject>> getPageObjects ()
```

Returns `List` of `Pair` objects, where each pair contains:
\- An `Integer` representing the object ID, which is required for
`updatePageObject(int,PdfPageObject)` and `removePageObject(int)`.
Object ID will remain same without mutate operations.
\- A `PdfPageObject` representing the page object.

The list will be empty if there are no supported page
objects present on the page, even if the page contains
other page object types.

| Returns |
| --- |
| `List<Pair<Integer, PdfPageObject>>` | `List` of `Pair` objects containing `Integer` and<br>`PdfPageObject`.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IllegalStateException` | if the `PdfRenderer.Page` is closed before<br> invocation. |

### getTextContents

```
public List<PdfPageTextContent> getTextContents ()
```

Return list of `PdfPageTextContent` found on the page, ordered left to right
and top to bottom. It contains all the content associated with text found on the page.
The list will be empty if there are no results found. Currently, localisation does
not have any impact on the order in which `PdfPageTextContent` is returned.

| Returns |
| --- |
| `List<PdfPageTextContent>` | list of text content found on the page.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IllegalStateException` | If the document/page is closed before invocation. |

### getTopPageObjectAtPosition

```
public Pair<Integer, PdfPageObject> getTopPageObjectAtPosition (PointF point,
                int[] types)
```

Retrieves the top-most page object at a specified position.

| Parameters |
| --- |
| `point` | `PointF`: The coordinates (as a `PointF`) on the page to check for page<br> objects.<br>This value cannot be `null`. |
| `types` | `int`: An array of `ERROR(/PdfPageObjectType.Type)` values. Only page objects whose<br> types are included in this array will be considered. If multiple matching<br> objects overlap at the specified point, only the one with the highest<br> z-index will be returned. The order of types within this array does not<br> influence the outcome.<br> If this array is empty, known supported `PdfPageObjectType`s will be<br> considered.<br>This value cannot be `null`. |

| Returns |
| --- |
| `Pair<Integer, PdfPageObject>` | A `Pair` containing:<br>- An `Integer` representing the unique ID of the page object.<br>  <br>- A `PdfPageObject` representing the found page object.<br>Returns null if no page object is found at the given position. |

| Throws |
| --- |
| `IllegalArgumentException` | if the provided type(s) are not supported. |
| `IllegalStateException` | if the `PdfRenderer.Page` is<br> closed before invocation |

### getWidth

```
public int getWidth ()
```

Returns the width of the `PdfRenderer.Page` object in points (1/72"). It is
not guaranteed that all pages will have the same width and the viewport should be resized
to the page width.

| Returns |
| --- |
| `int` | width of the page.<br>Value is 0 or greater |

| Throws |
| --- |
| `IllegalStateException` | If the document/page is closed before invocation. |

### removePageAnnotation

```
public void removePageAnnotation (int annotationId)
```

Removes the annotation with the specified id.

`PdfRenderer.write` needs to be called to get the updated PDF stream after calling
this method. `PdfRenderer.Page` instance can be closed before calling
`PdfRenderer.write`.

| Parameters |
| --- |
| `annotationId` | `int`: id of the annotation to remove from the page.<br>Value is 0 or greater |

| Throws |
| --- |
| `IllegalArgumentException` | if annotationId is negative or invalid or if the<br> remove operation failed. |
| `IllegalStateException` | if `PdfRenderer` or `PdfRenderer.Page` is<br> closed before invocation or if annotation is failed to<br> get removed from the page. |

### removePageObject

```
public void removePageObject (int objectId)
```

Removes the `PdfPageObject` with the specified ID.

`PdfRenderer.write` needs to be called to get the updated PDF stream after calling
this method. `PdfRenderer.Page` instance can be closed before calling
`PdfRenderer.write`.

| Parameters |
| --- |
| `objectId` | `int`: the id of the page object to remove from the page.<br>Value is 0 or greater |

| Throws |
| --- |
| `IllegalArgumentException` | if the provided objectId is negative or invalid or<br> if the remove operation failed. |
| `IllegalStateException` | if the page object cannot be removed. |

### render

```
public void render (Bitmap destination,
                Rect destClip,
                Matrix transform,
                RenderParams params)
```

Renders a page to a bitmap. In case of default zoom, the `Bitmap` dimensions will
be equal to the page dimensions. In this case, `Rect` parameter can be null.

In case of zoom, the `Rect` parameter needs to be specified which represents
the offset from top and left for tile generation purposes. In this case, the
`Bitmap` dimensions should be equal to the tile dimensions.

**Note:** The method will take care of closing the bitmap. Should be
invoked
on the `WorkerThread` as it is long-running task.

| Parameters |
| --- |
| `destination` | `Bitmap`: Destination bitmap to write to.<br>This value cannot be `null`. |
| `destClip` | `Rect`: If null, default zoom is applied. In case the value is non-null, the<br> value specifies the top top-left corner of the tile. |
| `transform` | `Matrix`: Applied to scale the bitmap up/down from default 1/72 points.<br>This value may be `null`. |
| `params` | `RenderParams`: Render params for the changing display mode, and / or to control the<br> appearance of annotations and PDF form content.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IllegalStateException` | If the document/page is closed before invocation. |

### render

```
public void render (Bitmap destination,
                Rect destClip,
                Matrix transform,
                int renderMode)
```

Renders a page to a bitmap.

You may optionally specify a rectangular clip in the bitmap bounds. No rendering
outside the clip will be performed, hence it is your responsibility to initialize
the bitmap outside the clip.

You may optionally specify a matrix to transform the content from page coordinates
which are in points (1/72") to bitmap coordinates which are in pixels. If this
matrix is not provided this method will apply a transformation that will fit the
whole page to the destination clip if provided or the destination bitmap if no
clip is provided.

The clip and transformation are useful for implementing tile rendering where the
destination bitmap contains a portion of the image, for example when zooming.
Another useful application is for printing where the size of the bitmap holding
the page is too large and a client can render the page in stripes.

**Note:** The destination bitmap format must be
`ARGB` or `RGB_565`.

**Note:** The optional transformation matrix must be affine as per
`Matrix.isAffine()`. Hence, you can specify
rotation, scaling, translation but not a perspective transformation.

| Parameters |
| --- |
| `destination` | `Bitmap`: Destination bitmap to which to render.<br>This value cannot be `null`. |
| `destClip` | `Rect`: Optional clip in the bitmap bounds.<br>This value may be `null`. |
| `transform` | `Matrix`: Optional transformation to apply when rendering.<br>This value may be `null`. |
| `renderMode` | `int`: The render mode.<br>Value is one of the following:<br>- `RENDER_MODE_FOR_DISPLAY`<br>- `RENDER_MODE_FOR_PRINT` |

**See also:**

- `RENDER_MODE_FOR_DISPLAY`
- `RENDER_MODE_FOR_PRINT`

### searchText

```
public List<PageMatchBounds> searchText (String query)
```

Search for the given string on the page and returns the bounds of all the matches. The
list will be empty if there are no matches on the page. If this function was
invoked previously for any page, it will wait for that operation to
complete before this operation is started.

**Note:** Should be invoked on the `WorkerThread`
as it is long-running task.

| Parameters |
| --- |
| `query` | `String`: plain search string for querying the document.<br>This value cannot be `null`. |

| Returns |
| --- |
| `List<PageMatchBounds>` | List of `PageMatchBounds` representing the bounds of each match on the<br>page.<br>This value cannot be `null`. |

| Throws |
| --- |
| `IllegalStateException` | If the document/page is closed before invocation. |

### selectContent

```
public PageSelection selectContent (SelectionBoundary start,
                SelectionBoundary stop)
```

Return a `PageSelection` which represents the selected content that spans between
the two boundaries. The boundaries can be either exactly defined with text indexes, or
approximately defined with points on the page. The resulting selection will also be
exactly defined with both indexes and points. If the start and stop boundary are both at
the same point, selects the word at that point. In case the selection from the given
boundaries result in an empty space, then the method returns `null`. The start and
stop `SelectionBoundary` in `PageSelection` resolves to the "nearest" index
when returned.

**Note:** Should be invoked on a `WorkerThread`
as it is long-running task.

| Parameters |
| --- |
| `start` | `SelectionBoundary`: boundary where the selection starts (inclusive).<br>This value cannot be `null`. |
| `stop` | `SelectionBoundary`: boundary where the selection stops (exclusive).<br>This value cannot be `null`. |

| Returns |
| --- |
| `PageSelection` | collection of the selected content for text, images, etc. |

| Throws |
| --- |
| `IllegalStateException` | If the document/page is closed before invocation. |

### updatePageAnnotation

```
public boolean updatePageAnnotation (int annotationId,
                PdfAnnotation annotation)
```

Update the given `PdfAnnotation` to the page.

Note: The `PdfAnnotationType` of the provided annotation must be the same as the
original annotation being updated.

`PdfRenderer.write` needs to be called to get the updated PDF stream after calling
this method. `PdfRenderer.Page` instance can be closed before calling
`PdfRenderer.write`.

| Parameters |
| --- |
| `annotationId` | `int`: id corresponding to which the annotation is to be updated.<br>Value is 0 or greater |
| `annotation` | `PdfAnnotation`: the annotation to update.<br>This value cannot be `null`. |

| Returns |
| --- |
| `boolean` | true if annotation is updated, false otherwise |

| Throws |
| --- |
| `IllegalArgumentException` | if the provided annotation is of<br> unsupported type i.e. `PdfAnnotationType.UNKNOWN`<br> or if the provided annotationId is negative or<br> if `PdfAnnotationType` of the provided annotation<br> is different from the original annotation's type |
| `IllegalStateException` | if `PdfRenderer` or `PdfRenderer.Page` is<br> closed before invocation |

### updatePageObject

```
public boolean updatePageObject (int objectId,
                PdfPageObject pageObject)
```

Update the given `PdfPageObject` to the page.

Note: This method only updates the parameters of the PageObject whose setters
are available. Attempting to update fields with no corresponding setters will
have no effect. Furthermore, the `PdfPageObjectType` of the provided pageObject
must be the same as the original pageObject being updated.

`PdfRenderer.write` needs to be called to get the updated PDF stream after calling
this method. `PdfRenderer.Page` instance can be closed before calling
`PdfRenderer.write`.

| Parameters |
| --- |
| `objectId` | `int`: The unique identifier of the page object to update.<br>Value is 0 or greater |
| `pageObject` | `PdfPageObject`: The `PdfPageObject` object to update.<br>This value cannot be `null`. |

| Returns |
| --- |
| `boolean` | true if page object is updated, false otherwise. |

| Throws |
| --- |
| `IllegalArgumentException` | if the provided `PdfPageObject` is unsupported or<br> if the `PdfPageObjectType` of the<br> provided pageObject is different from the original<br> pageObject's type. |
| `IllegalStateException` | if the `PdfRenderer.Page` is closed before<br> invocation. |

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

Content and code samples on this page are subject to the licenses described in the [Content License](https://developer.android.com/license). Java and OpenJDK are trademarks or registered trademarks of Oracle and/or its affiliates.

Last updated 2026-12-04 UTC.




\[\[\["Easy to understand","easyToUnderstand","thumb-up"\],\["Solved my problem","solvedMyProblem","thumb-up"\],\["Other","otherUp","thumb-up"\]\],\[\["Missing the information I need","missingTheInformationINeed","thumb-down"\],\["Too complicated / too many steps","tooComplicatedTooManySteps","thumb-down"\],\["Out of date","outOfDate","thumb-down"\],\["Samples / code issue","samplesCodeIssue","thumb-down"\],\["Other","otherDown","thumb-down"\]\],\["Last updated 2026-12-04 UTC."\],\[\],\[\]\]