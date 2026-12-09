Source: https://pdfium.googlesource.com/pdfium/+/main/public/fpdfview.h
Title: public/fpdfview.h - pdfium - Git at Google
Fetched: 2026-12-08T15:58:17.961Z

[pdfium](https://pdfium.googlesource.com/?format=HTML)/ [pdfium](https://pdfium.googlesource.com/pdfium/)/ [main](https://pdfium.googlesource.com/pdfium/+/main)/ [.](https://pdfium.googlesource.com/pdfium/+/main/)/ [public](https://pdfium.googlesource.com/pdfium/+/main/public)/fpdfview.h

blob: fdf2ec4b0ea8b5a02a517a7b19990e71a89bd970 \[ [file](https://pdfium.googlesource.com/pdfium/+/main/public/fpdfview.h)\]

|     |     |
| --- | --- |
|  | // Copyright 2014 The PDFium Authors |
|  | // Use of this source code is governed by a BSD-style license that can be |
|  | // found in the LICENSE file. |
|  |  |
|  | // Original code copyright 2014 Foxit Software Inc. http://www.foxitsoftware.com |
|  |  |
|  | // This is the main header file for embedders of PDFium. It provides APIs to |
|  | // initialize the library, load documents, and render pages, amongst other |
|  | // things. |
|  | // |
|  | // NOTE: None of the PDFium APIs are thread-safe. They expect to be called |
|  | // from a single thread. Barring that, embedders are required to ensure (via |
|  | // a mutex or similar) that only a single PDFium call can be made at a time. |
|  | // |
|  | // NOTE: External docs refer to this file as "fpdfview.h", so do not rename |
|  | // despite lack of consistency with other public files. |
|  |  |
|  | #ifndef PUBLIC\_FPDFVIEW\_H\_ |
|  | #define PUBLIC\_FPDFVIEW\_H\_ |
|  |  |
|  | // clang-format off |
|  |  |
|  | #include<stddef.h> |
|  |  |
|  | #if defined(\_WIN32) && !defined(\_\_WINDOWS\_\_) |
|  | #include<windows.h> |
|  | #endif |
|  |  |
|  | // PDF object types |
|  | #define FPDF\_OBJECT\_UNKNOWN 0 |
|  | #define FPDF\_OBJECT\_BOOLEAN 1 |
|  | #define FPDF\_OBJECT\_NUMBER 2 |
|  | #define FPDF\_OBJECT\_STRING 3 |
|  | #define FPDF\_OBJECT\_NAME 4 |
|  | #define FPDF\_OBJECT\_ARRAY 5 |
|  | #define FPDF\_OBJECT\_DICTIONARY 6 |
|  | #define FPDF\_OBJECT\_STREAM 7 |
|  | #define FPDF\_OBJECT\_NULLOBJ 8 |
|  | #define FPDF\_OBJECT\_REFERENCE 9 |
|  |  |
|  | // PDF text rendering modes |
|  | typedefenum{ |
|  | FPDF\_TEXTRENDERMODE\_UNKNOWN =-1, |
|  | FPDF\_TEXTRENDERMODE\_FILL =0, |
|  | FPDF\_TEXTRENDERMODE\_STROKE =1, |
|  | FPDF\_TEXTRENDERMODE\_FILL\_STROKE =2, |
|  | FPDF\_TEXTRENDERMODE\_INVISIBLE =3, |
|  | FPDF\_TEXTRENDERMODE\_FILL\_CLIP =4, |
|  | FPDF\_TEXTRENDERMODE\_STROKE\_CLIP =5, |
|  | FPDF\_TEXTRENDERMODE\_FILL\_STROKE\_CLIP =6, |
|  | FPDF\_TEXTRENDERMODE\_CLIP =7, |
|  | FPDF\_TEXTRENDERMODE\_LAST = FPDF\_TEXTRENDERMODE\_CLIP, |
|  | } FPDF\_TEXT\_RENDERMODE; |
|  |  |
|  | // PDF types - use incomplete types (never completed) to force API type safety. |
|  | typedefstruct fpdf\_action\_t\_\_\* FPDF\_ACTION; |
|  | typedefstruct fpdf\_annotation\_t\_\_\* FPDF\_ANNOTATION; |
|  | typedefstruct fpdf\_attachment\_t\_\_\* FPDF\_ATTACHMENT; |
|  | typedefstruct fpdf\_avail\_t\_\_\* FPDF\_AVAIL; |
|  | typedefstruct fpdf\_bitmap\_t\_\_\* FPDF\_BITMAP; |
|  | typedefstruct fpdf\_bookmark\_t\_\_\* FPDF\_BOOKMARK; |
|  | typedefstruct fpdf\_clippath\_t\_\_\* FPDF\_CLIPPATH; |
|  | typedefstruct fpdf\_dest\_t\_\_\* FPDF\_DEST; |
|  | typedefstruct fpdf\_document\_t\_\_\* FPDF\_DOCUMENT; |
|  | typedefstruct fpdf\_font\_t\_\_\* FPDF\_FONT; |
|  | typedefstruct fpdf\_form\_handle\_t\_\_\* FPDF\_FORMHANDLE; |
|  | typedefconststruct fpdf\_glyphpath\_t\_\_\* FPDF\_GLYPHPATH; |
|  | typedefstructfpdf\_javascript\_action\_t\* FPDF\_JAVASCRIPT\_ACTION; |
|  | typedefstruct fpdf\_link\_t\_\_\* FPDF\_LINK; |
|  | typedefstruct fpdf\_page\_t\_\_\* FPDF\_PAGE; |
|  | typedefstruct fpdf\_pagelink\_t\_\_\* FPDF\_PAGELINK; |
|  | typedefstruct fpdf\_pageobject\_t\_\_\* FPDF\_PAGEOBJECT;// (text, path, etc.) |
|  | typedefstruct fpdf\_pageobjectmark\_t\_\_\* FPDF\_PAGEOBJECTMARK; |
|  | typedefconststruct fpdf\_pagerange\_t\_\_\* FPDF\_PAGERANGE; |
|  | typedefconststructfpdf\_pathsegment\_t\* FPDF\_PATHSEGMENT; |
|  | typedefstruct fpdf\_schhandle\_t\_\_\* FPDF\_SCHHANDLE; |
|  | typedefconststruct fpdf\_signature\_t\_\_\* FPDF\_SIGNATURE; |
|  | typedefvoid\* FPDF\_SKIA\_CANVAS;// Passed into Skia as an SkCanvas. |
|  | typedefstruct fpdf\_structelement\_t\_\_\* FPDF\_STRUCTELEMENT; |
|  | typedefconststruct fpdf\_structelement\_attr\_t\_\_\* FPDF\_STRUCTELEMENT\_ATTR; |
|  | typedefconststruct fpdf\_structelement\_attr\_value\_t\_\_\* |
|  | FPDF\_STRUCTELEMENT\_ATTR\_VALUE; |
|  | typedefstruct fpdf\_structtree\_t\_\_\* FPDF\_STRUCTTREE; |
|  | typedefstruct fpdf\_textpage\_t\_\_\* FPDF\_TEXTPAGE; |
|  | typedefstruct fpdf\_widget\_t\_\_\* FPDF\_WIDGET; |
|  | typedefstruct fpdf\_xobject\_t\_\_\* FPDF\_XOBJECT; |
|  |  |
|  | // Basic data types |
|  | typedefint FPDF\_BOOL; |
|  | typedefint FPDF\_RESULT; |
|  | typedefunsignedlong FPDF\_DWORD; |
|  | typedeffloat FS\_FLOAT; |
|  |  |
|  | // Duplex types |
|  | typedefenum \_FPDF\_DUPLEXTYPE\_ { |
|  | DuplexUndefined=0, |
|  | Simplex, |
|  | DuplexFlipShortEdge, |
|  | DuplexFlipLongEdge |
|  | } FPDF\_DUPLEXTYPE; |
|  |  |
|  | // String types |
|  | typedefunsignedshort FPDF\_WCHAR; |
|  |  |
|  | // The public PDFium API uses three types of strings: byte string, wide string |
|  | // (UTF-16LE encoded), and platform dependent string. |
|  |  |
|  | // Public PDFium API type for byte strings. |
|  | typedefconstchar\* FPDF\_BYTESTRING; |
|  |  |
|  | // The public PDFium API always uses UTF-16LE encoded wide strings, each |
|  | // character uses 2 bytes (except surrogation), with the low byte first. |
|  | typedefconst FPDF\_WCHAR\* FPDF\_WIDESTRING; |
|  |  |
|  | // Structure for persisting a string beyond the duration of a callback. |
|  | // Note: although represented as a char\*, string may be interpreted as |
|  | // a UTF-16LE formated string. Used only by XFA callbacks. |
|  | typedefstruct FPDF\_BSTR\_ { |
|  | char\* str;// String buffer, manipulate only with FPDF\_BStr\_\* methods. |
|  | int len;// Length of the string, in bytes. |
|  | } FPDF\_BSTR; |
|  |  |
|  | // For Windows programmers: In most cases it's OK to treat FPDF\_WIDESTRING as a |
|  | // Windows unicode string, however, special care needs to be taken if you |
|  | // expect to process Unicode larger than 0xffff. |
|  | // |
|  | // For Linux/Unix programmers: most compiler/library environments use 4 bytes |
|  | // for a Unicode character, and you have to convert between FPDF\_WIDESTRING and |
|  | // system wide string by yourself. |
|  | typedefconstchar\* FPDF\_STRING; |
|  |  |
|  | // Matrix for transformation, in the form \[a b c d e f\], equivalent to: |
|  | // \| a b 0 \| |
|  | // \| c d 0 \| |
|  | // \| e f 1 \| |
|  | // |
|  | // Translation is performed with \[1 0 0 1 tx ty\]. |
|  | // Scaling is performed with \[sx 0 0 sy 0 0\]. |
|  | // See PDF Reference 1.7, 4.2.2 Common Transformations for more. |
|  | typedefstruct \_FS\_MATRIX\_ { |
|  | float a; |
|  | float b; |
|  | float c; |
|  | float d; |
|  | float e; |
|  | float f; |
|  | } FS\_MATRIX; |
|  |  |
|  | // Rectangle area(float) in device or page coordinate system. |
|  | typedefstruct \_FS\_RECTF\_ { |
|  | // The x-coordinate of the left-top corner. |
|  | float left; |
|  | // The y-coordinate of the left-top corner. |
|  | float top; |
|  | // The x-coordinate of the right-bottom corner. |
|  | float right; |
|  | // The y-coordinate of the right-bottom corner. |
|  | float bottom; |
|  | }\* FS\_LPRECTF, FS\_RECTF; |
|  |  |
|  | // Const Pointer to FS\_RECTF structure. |
|  | typedefconst FS\_RECTF\* FS\_LPCRECTF; |
|  |  |
|  | // Rectangle size. Coordinate system agnostic. |
|  | typedefstruct FS\_SIZEF\_ { |
|  | float width; |
|  | float height; |
|  | }\* FS\_LPSIZEF, FS\_SIZEF; |
|  |  |
|  | // Const Pointer to FS\_SIZEF structure. |
|  | typedefconst FS\_SIZEF\* FS\_LPCSIZEF; |
|  |  |
|  | // 2D Point. Coordinate system agnostic. |
|  | typedefstruct FS\_POINTF\_ { |
|  | float x; |
|  | float y; |
|  | }\* FS\_LPPOINTF, FS\_POINTF; |
|  |  |
|  | // Const Pointer to FS\_POINTF structure. |
|  | typedefconst FS\_POINTF\* FS\_LPCPOINTF; |
|  |  |
|  | typedefstruct \_FS\_QUADPOINTSF { |
|  | FS\_FLOAT x1; |
|  | FS\_FLOAT y1; |
|  | FS\_FLOAT x2; |
|  | FS\_FLOAT y2; |
|  | FS\_FLOAT x3; |
|  | FS\_FLOAT y3; |
|  | FS\_FLOAT x4; |
|  | FS\_FLOAT y4; |
|  | } FS\_QUADPOINTSF; |
|  |  |
|  | // Annotation enums. |
|  | typedefint FPDF\_ANNOTATION\_SUBTYPE; |
|  | typedefint FPDF\_ANNOT\_APPEARANCEMODE; |
|  |  |
|  | // Dictionary value types. |
|  | typedefint FPDF\_OBJECT\_TYPE; |
|  |  |
|  | #if defined(COMPONENT\_BUILD) |
|  | // FPDF\_EXPORT should be consistent with \|export\| in the pdfium\_fuzzer |
|  | // template in testing/fuzzers/BUILD.gn. |
|  | #if defined(WIN32) |
|  | #if defined(FPDF\_IMPLEMENTATION) |
|  | #define FPDF\_EXPORT \_\_declspec(dllexport) |
|  | #else |
|  | #define FPDF\_EXPORT \_\_declspec(dllimport) |
|  | #endif// defined(FPDF\_IMPLEMENTATION) |
|  | #else |
|  | #if defined(FPDF\_IMPLEMENTATION) |
|  | #define FPDF\_EXPORT \_\_attribute\_\_((visibility("default"))) |
|  | #else |
|  | #define FPDF\_EXPORT |
|  | #endif// defined(FPDF\_IMPLEMENTATION) |
|  | #endif// defined(WIN32) |
|  | #else |
|  | #define FPDF\_EXPORT |
|  | #endif// defined(COMPONENT\_BUILD) |
|  |  |
|  | #if defined(WIN32) && defined(FPDFSDK\_EXPORTS) |
|  | #define FPDF\_CALLCONV \_\_stdcall |
|  | #else |
|  | #define FPDF\_CALLCONV |
|  | #endif |
|  |  |
|  | // Exported Functions |
|  | #ifdef \_\_cplusplus |
|  | extern"C"{ |
|  | #endif |
|  |  |
|  | // PDF renderer types - Experimental. |
|  | // Selection of 2D graphics library to use for rendering to FPDF\_BITMAPs. |
|  | typedefenum{ |
|  | // Anti-Grain Geometry - https://sourceforge.net/projects/agg/ |
|  | FPDF\_RENDERERTYPE\_AGG =0, |
|  | // Skia - https://skia.org/ |
|  | FPDF\_RENDERERTYPE\_SKIA =1, |
|  | } FPDF\_RENDERER\_TYPE; |
|  |  |
|  | // PDF font library types - Experimental. |
|  | // Selection of font backend library to use. |
|  | typedefenum{ |
|  | // FreeType - https://freetype.org/ |
|  | FPDF\_FONTBACKENDTYPE\_FREETYPE =0, |
|  | // Fontations - https://github.com/googlefonts/fontations/ |
|  | FPDF\_FONTBACKENDTYPE\_FONTATIONS =1, |
|  | } FPDF\_FONT\_BACKEND\_TYPE; |
|  |  |
|  | // Process-wide options for initializing the library. |
|  | typedefstruct FPDF\_LIBRARY\_CONFIG\_ { |
|  | // Version number of the interface. Currently must be 2. |
|  | // Support for version 1 will be deprecated in the future. |
|  | int version; |
|  |  |
|  | // Array of paths to scan in place of the defaults when using built-in |
|  | // FXGE font loading code. The array is terminated by a NULL pointer. |
|  | // The Array may be NULL itself to use the default paths. May be ignored |
|  | // entirely depending upon the platform. |
|  | constchar\*\* m\_pUserFontPaths; |
|  |  |
|  | // Version 2. |
|  |  |
|  | // Pointer to the v8::Isolate to use, or NULL to force PDFium to create one. |
|  | void\* m\_pIsolate; |
|  |  |
|  | // The embedder data slot to use in the v8::Isolate to store PDFium's |
|  | // per-isolate data. The value needs to be in the range |
|  | // \[0, \|v8::Internals::kNumIsolateDataLots\|). Note that 0 is fine for most |\
|  | // embedders. |\
|  | unsignedint m\_v8EmbedderSlot; |\
|  |  |\
|  | // Version 3 - Experimental. |\
|  |  |\
|  | // Pointer to the V8::Platform to use. |\
|  | void\* m\_pPlatform; |\
|  |  |\
|  | // Version 4 - Experimental. |\
|  |  |\
|  | // Explicit specification of 2D graphics rendering library to use. |\
|  | // \|m\_RendererType\| must be a valid value for \|FPDF\_LIBRARY\_CONFIG\| versions |\
|  | // of this level or higher, or else the initialization will fail with an |\
|  | // immediate crash. |\
|  | // Note that use of a specified \|FPDF\_RENDERER\_TYPE\| value for which the |\
|  | // corresponding 2D graphics rendering library is not included in the build |\
|  | // will similarly fail with an immediate crash. |\
|  | FPDF\_RENDERER\_TYPE m\_RendererType; |\
|  |  |\
|  | // Version 5 - Experimental. |\
|  |  |\
|  | // Explicit specification of font library to use. |\
|  | // \|m\_FontLibraryType\| must be a valid value for \|FPDF\_LIBRARY\_CONFIG\| |\
|  | // versions of this level or higher, or else the initialization will fail with |\
|  | // an immediate crash. |\
|  | // Note that use of a specified \|FPDF\_FONT\_BACKEND\_TYPE\| value for which the |\
|  | // corresponding font library is not included in the build will similarly fail |\
|  | // with an immediate crash. |\
|  | FPDF\_FONT\_BACKEND\_TYPE m\_FontLibraryType; |\
|  |  |\
|  | // Version 6 - Experimental. |\
|  |  |\
|  | // Boolean to specify whether the experimental PDF 2.0 /BrotliDecode filter |\
|  | // is enabled. For setting the bool to true to have an effect, PDFium must be |\
|  | // built with \|PDF\_ENABLE\_BROTLI\|. |\
|  | FPDF\_BOOL m\_BrotliEnabled; |\
|  |  |\
|  | // Version 7 - Experimental. |\
|  |  |\
|  | // Boolean to specify whether PDFium creates a dedicated v8::Isolate for each |\
|  | // document. When true, \|m\_pIsolate\| must be NULL. |\
|  | FPDF\_BOOL m\_IsolatePerDocument; |\
|  | } FPDF\_LIBRARY\_CONFIG; |\
|  |  |\
|  | // Function: FPDF\_InitLibraryWithConfig |\
|  | // Initialize the PDFium library and allocate global resources for it. |\
|  | // Parameters: |\
|  | // config - configuration information as above. |\
|  | // Return value: |\
|  | // None. |\
|  | // Comments: |\
|  | // You have to call this function before you can call any PDF |\
|  | // processing functions. |\
|  | FPDF\_EXPORT void FPDF\_CALLCONV |\
|  | FPDF\_InitLibraryWithConfig(const FPDF\_LIBRARY\_CONFIG\* config); |\
|  |  |\
|  | // Function: FPDF\_InitLibrary |\
|  | // Initialize the PDFium library (alternative form). |\
|  | // Parameters: |\
|  | // None |\
|  | // Return value: |\
|  | // None. |\
|  | // Comments: |\
|  | // Convenience function to call FPDF\_InitLibraryWithConfig() with a |\
|  | // default configuration for backwards compatibility purposes. New |\
|  | // code should call FPDF\_InitLibraryWithConfig() instead. This will |\
|  | // be deprecated in the future. |\
|  | FPDF\_EXPORT void FPDF\_CALLCONV FPDF\_InitLibrary(); |\
|  |  |\
|  | // Function: FPDF\_DestroyLibrary |\
|  | // Release global resources allocated to the PDFium library by |\
|  | // FPDF\_InitLibrary() or FPDF\_InitLibraryWithConfig(). |\
|  | // Parameters: |\
|  | // None. |\
|  | // Return value: |\
|  | // None. |\
|  | // Comments: |\
|  | // After this function is called, you must not call any PDF |\
|  | // processing functions. |\
|  | // |\
|  | // Calling this function does not automatically close other |\
|  | // objects. It is recommended to close other objects before |\
|  | // closing the library with this function. |\
|  | FPDF\_EXPORT void FPDF\_CALLCONV FPDF\_DestroyLibrary(); |\
|  |  |\
|  | // Policy for accessing the local machine time. |\
|  | #define FPDF\_POLICY\_MACHINETIME\_ACCESS 0 |\
|  |  |\
|  | // Function: FPDF\_SetSandBoxPolicy |\
|  | // Set the policy for the sandbox environment. |\
|  | // Parameters: |\
|  | // policy - The specified policy for setting, for example: |\
|  | // FPDF\_POLICY\_MACHINETIME\_ACCESS. |\
|  | // enable - True to enable, false to disable the policy. |\
|  | // Return value: |\
|  | // None. |\
|  | FPDF\_EXPORT void FPDF\_CALLCONV FPDF\_SetSandBoxPolicy(FPDF\_DWORD policy, |\
|  | FPDF\_BOOL enable); |\
|  |  |\
|  | #if defined(\_WIN32) |\
|  | // Experimental API. |\
|  | // Function: FPDF\_SetPrintMode |\
|  | // Set printing mode when printing on Windows. |\
|  | // Parameters: |\
|  | // mode - FPDF\_PRINTMODE\_EMF to output EMF (default) |\
|  | // FPDF\_PRINTMODE\_TEXTONLY to output text only (for charstream |\
|  | // devices) |\
|  | // FPDF\_PRINTMODE\_POSTSCRIPT2 to output level 2 PostScript into |\
|  | // EMF as a series of GDI comments. |\
|  | // FPDF\_PRINTMODE\_POSTSCRIPT3 to output level 3 PostScript into |\
|  | // EMF as a series of GDI comments. |\
|  | // FPDF\_PRINTMODE\_POSTSCRIPT2\_PASSTHROUGH to output level 2 |\
|  | // PostScript via ExtEscape() in PASSTHROUGH mode. |\
|  | // FPDF\_PRINTMODE\_POSTSCRIPT3\_PASSTHROUGH to output level 3 |\
|  | // PostScript via ExtEscape() in PASSTHROUGH mode. |\
|  | // FPDF\_PRINTMODE\_EMF\_IMAGE\_MASKS to output EMF, with more |\
|  | // efficient processing of documents containing image masks. |\
|  | // FPDF\_PRINTMODE\_POSTSCRIPT3\_TYPE42 to output level 3 |\
|  | // PostScript with embedded Type 42 fonts, when applicable, into |\
|  | // EMF as a series of GDI comments. |\
|  | // FPDF\_PRINTMODE\_POSTSCRIPT3\_TYPE42\_PASSTHROUGH to output level |\
|  | // 3 PostScript with embedded Type 42 fonts, when applicable, |\
|  | // via ExtEscape() in PASSTHROUGH mode. |\
|  | // Return value: |\
|  | // True if successful, false if unsuccessful (typically invalid input). |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV FPDF\_SetPrintMode(int mode); |\
|  | #endif// defined(\_WIN32) |\
|  |  |\
|  | // Function: FPDF\_LoadDocument |\
|  | // Open and load a PDF document. |\
|  | // Parameters: |\
|  | // file\_path - Path to the PDF file (including extension). |\
|  | // password - A string used as the password for the PDF file. |\
|  | // If no password is needed, empty or NULL can be used. |\
|  | // See comments below regarding the encoding. |\
|  | // Return value: |\
|  | // A handle to the loaded document, or NULL on failure. |\
|  | // Comments: |\
|  | // Loaded document can be closed by FPDF\_CloseDocument(). |\
|  | // If this function fails, you can use FPDF\_GetLastError() to retrieve |\
|  | // the reason why it failed. |\
|  | // |\
|  | // The encoding for \|file\_path\| is UTF-8. |\
|  | // |\
|  | // The encoding for \|password\| can be either UTF-8 or Latin-1. PDFs, |\
|  | // depending on the security handler revision, will only accept one or |\
|  | // the other encoding. If \|password\|'s encoding and the PDF's expected |\
|  | // encoding do not match, FPDF\_LoadDocument() will automatically |\
|  | // convert \|password\| to the other encoding. |\
|  | FPDF\_EXPORT FPDF\_DOCUMENT FPDF\_CALLCONV |\
|  | FPDF\_LoadDocument(FPDF\_STRING file\_path, FPDF\_BYTESTRING password); |\
|  |  |\
|  | // Function: FPDF\_LoadMemDocument |\
|  | // Open and load a PDF document from memory. |\
|  | // Parameters: |\
|  | // data\_buf - Pointer to a buffer containing the PDF document. |\
|  | // size - Number of bytes in the PDF document. |\
|  | // password - A string used as the password for the PDF file. |\
|  | // If no password is needed, empty or NULL can be used. |\
|  | // Return value: |\
|  | // A handle to the loaded document, or NULL on failure. |\
|  | // Comments: |\
|  | // The memory buffer must remain valid when the document is open. |\
|  | // The loaded document can be closed by FPDF\_CloseDocument. |\
|  | // If this function fails, you can use FPDF\_GetLastError() to retrieve |\
|  | // the reason why it failed. |\
|  | // |\
|  | // See the comments for FPDF\_LoadDocument() regarding the encoding for |\
|  | // \|password\|. |\
|  | // Notes: |\
|  | // If PDFium is built with the XFA module, the application should call |\
|  | // FPDF\_LoadXFA() function after the PDF document loaded to support XFA |\
|  | // fields defined in the fpdfformfill.h file. |\
|  | FPDF\_EXPORT FPDF\_DOCUMENT FPDF\_CALLCONV |\
|  | FPDF\_LoadMemDocument(constvoid\* data\_buf,int size, FPDF\_BYTESTRING password); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_LoadMemDocument64 |\
|  | // Open and load a PDF document from memory. |\
|  | // Parameters: |\
|  | // data\_buf - Pointer to a buffer containing the PDF document. |\
|  | // size - Number of bytes in the PDF document. |\
|  | // password - A string used as the password for the PDF file. |\
|  | // If no password is needed, empty or NULL can be used. |\
|  | // Return value: |\
|  | // A handle to the loaded document, or NULL on failure. |\
|  | // Comments: |\
|  | // The memory buffer must remain valid when the document is open. |\
|  | // The loaded document can be closed by FPDF\_CloseDocument. |\
|  | // If this function fails, you can use FPDF\_GetLastError() to retrieve |\
|  | // the reason why it failed. |\
|  | // |\
|  | // See the comments for FPDF\_LoadDocument() regarding the encoding for |\
|  | // \|password\|. |\
|  | // Notes: |\
|  | // If PDFium is built with the XFA module, the application should call |\
|  | // FPDF\_LoadXFA() function after the PDF document loaded to support XFA |\
|  | // fields defined in the fpdfformfill.h file. |\
|  | FPDF\_EXPORT FPDF\_DOCUMENT FPDF\_CALLCONV |\
|  | FPDF\_LoadMemDocument64(constvoid\* data\_buf, |\
|  | size\_t size, |\
|  | FPDF\_BYTESTRING password); |\
|  |  |\
|  | // Structure for custom file access. |\
|  | typedefstruct{ |\
|  | // File length, in bytes. |\
|  | unsignedlong m\_FileLen; |\
|  |  |\
|  | // A function pointer for getting a block of data from a specific position. |\
|  | // Position is specified by byte offset from the beginning of the file. |\
|  | // The pointer to the buffer is never NULL and the size is never 0. |\
|  | // The position and size will never go out of range of the file length. |\
|  | // It may be possible for PDFium to call this function multiple times for |\
|  | // the same position. |\
|  | // Return value: should be non-zero if successful, zero for error. |\
|  | int(\*m\_GetBlock)(void\* param, |\
|  | unsignedlong position, |\
|  | unsignedchar\* pBuf, |\
|  | unsignedlong size); |\
|  |  |\
|  | // A custom pointer for all implementation specific data. This pointer will |\
|  | // be used as the first parameter to the m\_GetBlock callback. |\
|  | void\* m\_Param; |\
|  | } FPDF\_FILEACCESS; |\
|  |  |\
|  | // Structure for file reading or writing (I/O). |\
|  | // |\
|  | // Note: This is a handler and should be implemented by callers, |\
|  | // and is only used from XFA. |\
|  | typedefstruct FPDF\_FILEHANDLER\_ { |\
|  | // User-defined data. |\
|  | // Note: Callers can use this field to track controls. |\
|  | void\* clientData; |\
|  |  |\
|  | // Callback function to release the current file stream object. |\
|  | // |\
|  | // Parameters: |\
|  | // clientData - Pointer to user-defined data. |\
|  | // Returns: |\
|  | // None. |\
|  | void(\*Release)(void\* clientData); |\
|  |  |\
|  | // Callback function to retrieve the current file stream size. |\
|  | // |\
|  | // Parameters: |\
|  | // clientData - Pointer to user-defined data. |\
|  | // Returns: |\
|  | // Size of file stream. |\
|  | FPDF\_DWORD (\*GetSize)(void\* clientData); |\
|  |  |\
|  | // Callback function to read data from the current file stream. |\
|  | // |\
|  | // Parameters: |\
|  | // clientData - Pointer to user-defined data. |\
|  | // offset - Offset position starts from the beginning of file |\
|  | // stream. This parameter indicates reading position. |\
|  | // buffer - Memory buffer to store data which are read from |\
|  | // file stream. This parameter should not be NULL. |\
|  | // size - Size of data which should be read from file stream, |\
|  | // in bytes. The buffer indicated by \|buffer\| must be |\
|  | // large enough to store specified data. |\
|  | // Returns: |\
|  | // 0 for success, other value for failure. |\
|  | FPDF\_RESULT (\*ReadBlock)(void\* clientData, |\
|  | FPDF\_DWORD offset, |\
|  | void\* buffer, |\
|  | FPDF\_DWORD size); |\
|  |  |\
|  | // Callback function to write data into the current file stream. |\
|  | // |\
|  | // Parameters: |\
|  | // clientData - Pointer to user-defined data. |\
|  | // offset - Offset position starts from the beginning of file |\
|  | // stream. This parameter indicates writing position. |\
|  | // buffer - Memory buffer contains data which is written into |\
|  | // file stream. This parameter should not be NULL. |\
|  | // size - Size of data which should be written into file |\
|  | // stream, in bytes. |\
|  | // Returns: |\
|  | // 0 for success, other value for failure. |\
|  | FPDF\_RESULT (\*WriteBlock)(void\* clientData, |\
|  | FPDF\_DWORD offset, |\
|  | constvoid\* buffer, |\
|  | FPDF\_DWORD size); |\
|  | // Callback function to flush all internal accessing buffers. |\
|  | // |\
|  | // Parameters: |\
|  | // clientData - Pointer to user-defined data. |\
|  | // Returns: |\
|  | // 0 for success, other value for failure. |\
|  | FPDF\_RESULT (\*Flush)(void\* clientData); |\
|  |  |\
|  | // Callback function to change file size. |\
|  | // |\
|  | // Description: |\
|  | // This function is called under writing mode usually. Implementer |\
|  | // can determine whether to realize it based on application requests. |\
|  | // Parameters: |\
|  | // clientData - Pointer to user-defined data. |\
|  | // size - New size of file stream, in bytes. |\
|  | // Returns: |\
|  | // 0 for success, other value for failure. |\
|  | FPDF\_RESULT (\*Truncate)(void\* clientData, FPDF\_DWORD size); |\
|  | } FPDF\_FILEHANDLER; |\
|  |  |\
|  | // Function: FPDF\_LoadCustomDocument |\
|  | // Load PDF document from a custom access descriptor. |\
|  | // Parameters: |\
|  | // pFileAccess - A structure for accessing the file. |\
|  | // password - Optional password for decrypting the PDF file. |\
|  | // Return value: |\
|  | // A handle to the loaded document, or NULL on failure. |\
|  | // Comments: |\
|  | // The application must keep the file resources \|pFileAccess\| points to |\
|  | // valid until the returned FPDF\_DOCUMENT is closed. \|pFileAccess\| |\
|  | // itself does not need to outlive the FPDF\_DOCUMENT. |\
|  | // |\
|  | // The loaded document can be closed with FPDF\_CloseDocument(). |\
|  | // |\
|  | // See the comments for FPDF\_LoadDocument() regarding the encoding for |\
|  | // \|password\|. |\
|  | // Notes: |\
|  | // If PDFium is built with the XFA module, the application should call |\
|  | // FPDF\_LoadXFA() function after the PDF document loaded to support XFA |\
|  | // fields defined in the fpdfformfill.h file. |\
|  | FPDF\_EXPORT FPDF\_DOCUMENT FPDF\_CALLCONV |\
|  | FPDF\_LoadCustomDocument(FPDF\_FILEACCESS\* pFileAccess, FPDF\_BYTESTRING password); |\
|  |  |\
|  | // Function: FPDF\_GetFileVersion |\
|  | // Get the file version of the given PDF document. |\
|  | // Parameters: |\
|  | // doc - Handle to a document. |\
|  | // fileVersion - The PDF file version. File version: 14 for 1.4, 15 |\
|  | // for 1.5, ... |\
|  | // Return value: |\
|  | // True if succeeds, false otherwise. |\
|  | // Comments: |\
|  | // If the document was created by FPDF\_CreateNewDocument, |\
|  | // then this function will always fail. |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV FPDF\_GetFileVersion(FPDF\_DOCUMENT doc, |\
|  | int\* fileVersion); |\
|  |  |\
|  | #define FPDF\_ERR\_SUCCESS 0// No error. |\
|  | #define FPDF\_ERR\_UNKNOWN 1// Unknown error. |\
|  | #define FPDF\_ERR\_FILE 2// File not found or could not be opened. |\
|  | #define FPDF\_ERR\_FORMAT 3// File not in PDF format or corrupted. |\
|  | #define FPDF\_ERR\_PASSWORD 4// Password required or incorrect password. |\
|  | #define FPDF\_ERR\_SECURITY 5// Unsupported security scheme. |\
|  | #define FPDF\_ERR\_PAGE 6// Page not found or content error. |\
|  | #ifdef PDF\_ENABLE\_XFA |\
|  | #define FPDF\_ERR\_XFALOAD 7// Load XFA error. |\
|  | #define FPDF\_ERR\_XFALAYOUT 8// Layout XFA error. |\
|  | #endif// PDF\_ENABLE\_XFA |\
|  |  |\
|  | // Function: FPDF\_GetLastError |\
|  | // Get last error code when a function fails. |\
|  | // Parameters: |\
|  | // None. |\
|  | // Return value: |\
|  | // A 32-bit integer indicating error code as defined above. |\
|  | // Comments: |\
|  | // If the previous SDK call succeeded, the return value of this |\
|  | // function is not defined. This function only works in conjunction |\
|  | // with APIs that mention FPDF\_GetLastError() in their documentation. |\
|  | FPDF\_EXPORT unsignedlong FPDF\_CALLCONV FPDF\_GetLastError(); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_DocumentHasValidCrossReferenceTable |\
|  | // Whether the document's cross reference table is valid or not. |\
|  | // Parameters: |\
|  | // document - Handle to a document. Returned by FPDF\_LoadDocument. |\
|  | // Return value: |\
|  | // True if the PDF parser did not encounter problems parsing the cross |\
|  | // reference table. False if the parser could not parse the cross |\
|  | // reference table and the table had to be rebuild from other data |\
|  | // within the document. |\
|  | // Comments: |\
|  | // The return value can change over time as the PDF parser evolves. |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV |\
|  | FPDF\_DocumentHasValidCrossReferenceTable(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_GetTrailerEnds |\
|  | // Get the byte offsets of trailer ends. |\
|  | // Parameters: |\
|  | // document - Handle to document. Returned by FPDF\_LoadDocument(). |\
|  | // buffer - The address of a buffer that receives the |\
|  | // byte offsets. |\
|  | // length - The size, in ints, of \|buffer\|. |\
|  | // Return value: |\
|  | // Returns the number of ints in the buffer on success, 0 on error. |\
|  | // |\
|  | // \|buffer\| is an array of integers that describes the exact byte offsets of the |\
|  | // trailer ends in the document. If \|length\| is less than the returned length, |\
|  | // or \|document\| or \|buffer\| is NULL, \|buffer\| will not be modified. |\
|  | FPDF\_EXPORT unsignedlong FPDF\_CALLCONV |\
|  | FPDF\_GetTrailerEnds(FPDF\_DOCUMENT document, |\
|  | unsignedint\* buffer, |\
|  | unsignedlong length); |\
|  |  |\
|  | // Function: FPDF\_GetDocPermissions |\
|  | // Get file permission flags of the document. |\
|  | // Parameters: |\
|  | // document - Handle to a document. Returned by FPDF\_LoadDocument. |\
|  | // Return value: |\
|  | // A 32-bit integer indicating permission flags. Please refer to the |\
|  | // PDF Reference for detailed descriptions. If the document is not |\
|  | // protected or was unlocked by the owner, 0xffffffff will be returned. |\
|  | FPDF\_EXPORT unsignedlong FPDF\_CALLCONV |\
|  | FPDF\_GetDocPermissions(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Function: FPDF\_GetDocUserPermissions |\
|  | // Get user file permission flags of the document. |\
|  | // Parameters: |\
|  | // document - Handle to a document. Returned by FPDF\_LoadDocument. |\
|  | // Return value: |\
|  | // A 32-bit integer indicating permission flags. Please refer to the |\
|  | // PDF Reference for detailed descriptions. If the document is not |\
|  | // protected, 0xffffffff will be returned. Always returns user |\
|  | // permissions, even if the document was unlocked by the owner. |\
|  | FPDF\_EXPORT unsignedlong FPDF\_CALLCONV |\
|  | FPDF\_GetDocUserPermissions(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Function: FPDF\_GetSecurityHandlerRevision |\
|  | // Get the revision for the security handler. |\
|  | // Parameters: |\
|  | // document - Handle to a document. Returned by FPDF\_LoadDocument. |\
|  | // Return value: |\
|  | // The security handler revision number. Please refer to the PDF |\
|  | // Reference for a detailed description. If the document is not |\
|  | // protected, -1 will be returned. |\
|  | FPDF\_EXPORT int FPDF\_CALLCONV |\
|  | FPDF\_GetSecurityHandlerRevision(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Function: FPDF\_GetPageCount |\
|  | // Get total number of pages in the document. |\
|  | // Parameters: |\
|  | // document - Handle to document. Returned by FPDF\_LoadDocument. |\
|  | // Return value: |\
|  | // Total number of pages in the document. |\
|  | FPDF\_EXPORT int FPDF\_CALLCONV FPDF\_GetPageCount(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Function: FPDF\_LoadPage |\
|  | // Load a page inside the document. |\
|  | // Parameters: |\
|  | // document - Handle to document. Returned by FPDF\_LoadDocument |\
|  | // page\_index - Index number of the page. 0 for the first page. |\
|  | // Return value: |\
|  | // A handle to the loaded page, or NULL if page load fails. |\
|  | // Comments: |\
|  | // The loaded page can be rendered to devices using FPDF\_RenderPage. |\
|  | // The loaded page can be closed using FPDF\_ClosePage. |\
|  | FPDF\_EXPORT FPDF\_PAGE FPDF\_CALLCONV FPDF\_LoadPage(FPDF\_DOCUMENT document, |\
|  | int page\_index); |\
|  |  |\
|  | // Experimental API |\
|  | // Function: FPDF\_GetPageWidthF |\
|  | // Get page width. |\
|  | // Parameters: |\
|  | // page - Handle to the page. Returned by FPDF\_LoadPage(). |\
|  | // Return value: |\
|  | // Page width (excluding non-displayable area) measured in points. |\
|  | // One point is 1/72 inch (around 0.3528 mm). |\
|  | // Comments: |\
|  | // Changing the rotation of \|page\| affects the return value. |\
|  | FPDF\_EXPORT float FPDF\_CALLCONV FPDF\_GetPageWidthF(FPDF\_PAGE page); |\
|  |  |\
|  | // Function: FPDF\_GetPageWidth |\
|  | // Get page width. |\
|  | // Parameters: |\
|  | // page - Handle to the page. Returned by FPDF\_LoadPage. |\
|  | // Return value: |\
|  | // Page width (excluding non-displayable area) measured in points. |\
|  | // One point is 1/72 inch (around 0.3528 mm). |\
|  | // Note: |\
|  | // Prefer FPDF\_GetPageWidthF() above. This will be deprecated in the |\
|  | // future. |\
|  | // Comments: |\
|  | // Changing the rotation of \|page\| affects the return value. |\
|  | FPDF\_EXPORT double FPDF\_CALLCONV FPDF\_GetPageWidth(FPDF\_PAGE page); |\
|  |  |\
|  | // Experimental API |\
|  | // Function: FPDF\_GetPageHeightF |\
|  | // Get page height. |\
|  | // Parameters: |\
|  | // page - Handle to the page. Returned by FPDF\_LoadPage(). |\
|  | // Return value: |\
|  | // Page height (excluding non-displayable area) measured in points. |\
|  | // One point is 1/72 inch (around 0.3528 mm) |\
|  | // Comments: |\
|  | // Changing the rotation of \|page\| affects the return value. |\
|  | FPDF\_EXPORT float FPDF\_CALLCONV FPDF\_GetPageHeightF(FPDF\_PAGE page); |\
|  |  |\
|  | // Function: FPDF\_GetPageHeight |\
|  | // Get page height. |\
|  | // Parameters: |\
|  | // page - Handle to the page. Returned by FPDF\_LoadPage. |\
|  | // Return value: |\
|  | // Page height (excluding non-displayable area) measured in points. |\
|  | // One point is 1/72 inch (around 0.3528 mm) |\
|  | // Note: |\
|  | // Prefer FPDF\_GetPageHeightF() above. This will be deprecated in the |\
|  | // future. |\
|  | // Comments: |\
|  | // Changing the rotation of \|page\| affects the return value. |\
|  | FPDF\_EXPORT double FPDF\_CALLCONV FPDF\_GetPageHeight(FPDF\_PAGE page); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_GetPageBoundingBox |\
|  | // Get the bounding box of the page. This is the intersection between |\
|  | // its media box and its crop box. |\
|  | // Parameters: |\
|  | // page - Handle to the page. Returned by FPDF\_LoadPage. |\
|  | // rect - Pointer to a rect to receive the page bounding box. |\
|  | // On an error, \|rect\| won't be filled. |\
|  | // Return value: |\
|  | // True for success. |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV FPDF\_GetPageBoundingBox(FPDF\_PAGE page, |\
|  | FS\_RECTF\* rect); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_GetPageSizeByIndexF |\
|  | // Get the size of the page at the given index. |\
|  | // Parameters: |\
|  | // document - Handle to document. Returned by FPDF\_LoadDocument(). |\
|  | // page\_index - Page index, zero for the first page. |\
|  | // size - Pointer to a FS\_SIZEF to receive the page size. |\
|  | // (in points). |\
|  | // Return value: |\
|  | // Non-zero for success. 0 for error (document or page not found). |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV |\
|  | FPDF\_GetPageSizeByIndexF(FPDF\_DOCUMENT document, |\
|  | int page\_index, |\
|  | FS\_SIZEF\* size); |\
|  |  |\
|  | // Function: FPDF\_GetPageSizeByIndex |\
|  | // Get the size of the page at the given index. |\
|  | // Parameters: |\
|  | // document - Handle to document. Returned by FPDF\_LoadDocument. |\
|  | // page\_index - Page index, zero for the first page. |\
|  | // width - Pointer to a double to receive the page width |\
|  | // (in points). |\
|  | // height - Pointer to a double to receive the page height |\
|  | // (in points). |\
|  | // Return value: |\
|  | // Non-zero for success. 0 for error (document or page not found). |\
|  | // Note: |\
|  | // Prefer FPDF\_GetPageSizeByIndexF() above. This will be deprecated in |\
|  | // the future. |\
|  | FPDF\_EXPORT int FPDF\_CALLCONV FPDF\_GetPageSizeByIndex(FPDF\_DOCUMENT document, |\
|  | int page\_index, |\
|  | double\* width, |\
|  | double\* height); |\
|  |  |\
|  | // Page rendering flags. They can be combined with bit-wise OR. |\
|  | // |\
|  | // Set if annotations are to be rendered. |\
|  | #define FPDF\_ANNOT 0x01 |\
|  | // Set if using text rendering optimized for LCD display. This flag will only |\
|  | // take effect if anti-aliasing is enabled for text. |\
|  | #define FPDF\_LCD\_TEXT 0x02 |\
|  | // Don't use the native text output available on some platforms |\
|  | #define FPDF\_NO\_NATIVETEXT 0x04 |\
|  | // Grayscale output. |\
|  | #define FPDF\_GRAYSCALE 0x08 |\
|  | // Obsolete, has no effect, retained for compatibility. |\
|  | #define FPDF\_DEBUG\_INFO 0x80 |\
|  | // Obsolete, has no effect, retained for compatibility. |\
|  | #define FPDF\_NO\_CATCH 0x100 |\
|  | // Limit image cache size. |\
|  | #define FPDF\_RENDER\_LIMITEDIMAGECACHE 0x200 |\
|  | // Always use halftone for image stretching. |\
|  | #define FPDF\_RENDER\_FORCEHALFTONE 0x400 |\
|  | // Render for printing. |\
|  | #define FPDF\_PRINTING 0x800 |\
|  | // Set to disable anti-aliasing on text. This flag will also disable LCD |\
|  | // optimization for text rendering. |\
|  | #define FPDF\_RENDER\_NO\_SMOOTHTEXT 0x1000 |\
|  | // Set to disable anti-aliasing on images. |\
|  | #define FPDF\_RENDER\_NO\_SMOOTHIMAGE 0x2000 |\
|  | // Set to disable anti-aliasing on paths. |\
|  | #define FPDF\_RENDER\_NO\_SMOOTHPATH 0x4000 |\
|  | // Set whether to render in a reverse Byte order, this flag is only used when |\
|  | // rendering to a bitmap. |\
|  | #define FPDF\_REVERSE\_BYTE\_ORDER 0x10 |\
|  | // Set whether fill paths need to be stroked. This flag is only used when |\
|  | // FPDF\_COLORSCHEME is passed in, since with a single fill color for paths the |\
|  | // boundaries of adjacent fill paths are less visible. |\
|  | #define FPDF\_CONVERT\_FILL\_TO\_STROKE 0x20 |\
|  |  |\
|  | // Struct for color scheme. |\
|  | // Each should be a 32-bit value specifying the color, in 8888 ARGB format. |\
|  | typedefstruct FPDF\_COLORSCHEME\_ { |\
|  | FPDF\_DWORD path\_fill\_color; |\
|  | FPDF\_DWORD path\_stroke\_color; |\
|  | FPDF\_DWORD text\_fill\_color; |\
|  | FPDF\_DWORD text\_stroke\_color; |\
|  | } FPDF\_COLORSCHEME; |\
|  |  |\
|  | #ifdef \_WIN32 |\
|  | // Function: FPDF\_RenderPage |\
|  | // Render contents of a page to a device (screen, bitmap, or printer). |\
|  | // This function is only supported on Windows. |\
|  | // Parameters: |\
|  | // dc - Handle to the device context. |\
|  | // page - Handle to the page. Returned by FPDF\_LoadPage. |\
|  | // start\_x - Left pixel position of the display area in |\
|  | // device coordinates. |\
|  | // start\_y - Top pixel position of the display area in device |\
|  | // coordinates. |\
|  | // size\_x - Horizontal size (in pixels) for displaying the page. |\
|  | // size\_y - Vertical size (in pixels) for displaying the page. |\
|  | // rotate - Page orientation: |\
|  | // 0 (normal) |\
|  | // 1 (rotated 90 degrees clockwise) |\
|  | // 2 (rotated 180 degrees) |\
|  | // 3 (rotated 90 degrees counter-clockwise) |\
|  | // flags - 0 for normal display, or combination of flags |\
|  | // defined above. |\
|  | // Return value: |\
|  | // Returns true if the page is rendered successfully, false otherwise. |\
|  |  |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV FPDF\_RenderPage(HDC dc, |\
|  | FPDF\_PAGE page, |\
|  | int start\_x, |\
|  | int start\_y, |\
|  | int size\_x, |\
|  | int size\_y, |\
|  | int rotate, |\
|  | int flags); |\
|  | #endif |\
|  |  |\
|  | // Function: FPDF\_RenderPageBitmap |\
|  | // Render contents of a page to a device independent bitmap. |\
|  | // Parameters: |\
|  | // bitmap - Handle to the device independent bitmap (as the |\
|  | // output buffer). The bitmap handle can be created |\
|  | // by FPDFBitmap\_Create or retrieved from an image |\
|  | // object by FPDFImageObj\_GetBitmap. |\
|  | // page - Handle to the page. Returned by FPDF\_LoadPage |\
|  | // start\_x - Left pixel position of the display area in |\
|  | // bitmap coordinates. |\
|  | // start\_y - Top pixel position of the display area in bitmap |\
|  | // coordinates. |\
|  | // size\_x - Horizontal size (in pixels) for displaying the page. |\
|  | // size\_y - Vertical size (in pixels) for displaying the page. |\
|  | // rotate - Page orientation: |\
|  | // 0 (normal) |\
|  | // 1 (rotated 90 degrees clockwise) |\
|  | // 2 (rotated 180 degrees) |\
|  | // 3 (rotated 90 degrees counter-clockwise) |\
|  | // flags - 0 for normal display, or combination of the Page |\
|  | // Rendering flags defined above. With the FPDF\_ANNOT |\
|  | // flag, it renders all annotations that do not require |\
|  | // user-interaction, which are all annotations except |\
|  | // widget and popup annotations. |\
|  | // Return value: |\
|  | // None. |\
|  | FPDF\_EXPORT void FPDF\_CALLCONV FPDF\_RenderPageBitmap(FPDF\_BITMAP bitmap, |\
|  | FPDF\_PAGE page, |\
|  | int start\_x, |\
|  | int start\_y, |\
|  | int size\_x, |\
|  | int size\_y, |\
|  | int rotate, |\
|  | int flags); |\
|  |  |\
|  | // Function: FPDF\_RenderPageBitmapWithMatrix |\
|  | // Render contents of a page to a device independent bitmap. |\
|  | // Parameters: |\
|  | // bitmap - Handle to the device independent bitmap (as the |\
|  | // output buffer). The bitmap handle can be created |\
|  | // by FPDFBitmap\_Create or retrieved by |\
|  | // FPDFImageObj\_GetBitmap. |\
|  | // page - Handle to the page. Returned by FPDF\_LoadPage. |\
|  | // matrix - The transform matrix, which must be invertible. |\
|  | // See PDF Reference 1.7, 4.2.2 Common Transformations. |\
|  | // clipping - The rect to clip to in device coords. |\
|  | // flags - 0 for normal display, or combination of the Page |\
|  | // Rendering flags defined above. With the FPDF\_ANNOT |\
|  | // flag, it renders all annotations that do not require |\
|  | // user-interaction, which are all annotations except |\
|  | // widget and popup annotations. |\
|  | // Return value: |\
|  | // None. Note that behavior is undefined if det of \|matrix\| is 0. |\
|  | FPDF\_EXPORT void FPDF\_CALLCONV |\
|  | FPDF\_RenderPageBitmapWithMatrix(FPDF\_BITMAP bitmap, |\
|  | FPDF\_PAGE page, |\
|  | const FS\_MATRIX\* matrix, |\
|  | const FS\_RECTF\* clipping, |\
|  | int flags); |\
|  |  |\
|  | #if defined(PDF\_USE\_SKIA) |\
|  | // Experimental API. |\
|  | // Function: FPDF\_RenderPageSkia |\
|  | // Render contents of a page to a Skia SkCanvas. |\
|  | // Parameters: |\
|  | // canvas - SkCanvas to render to. |\
|  | // page - Handle to the page. |\
|  | // size\_x - Horizontal size (in pixels) for displaying the page. |\
|  | // size\_y - Vertical size (in pixels) for displaying the page. |\
|  | // Return value: |\
|  | // None. |\
|  | FPDF\_EXPORT void FPDF\_CALLCONV FPDF\_RenderPageSkia(FPDF\_SKIA\_CANVAS canvas, |\
|  | FPDF\_PAGE page, |\
|  | int size\_x, |\
|  | int size\_y); |\
|  | #endif |\
|  |  |\
|  | // Function: FPDF\_ClosePage |\
|  | // Close a loaded PDF page. |\
|  | // Parameters: |\
|  | // page - Handle to the loaded page. |\
|  | // Return value: |\
|  | // None. |\
|  | FPDF\_EXPORT void FPDF\_CALLCONV FPDF\_ClosePage(FPDF\_PAGE page); |\
|  |  |\
|  | // Function: FPDF\_CloseDocument |\
|  | // Close a loaded PDF document. |\
|  | // Parameters: |\
|  | // document - Handle to the loaded document. |\
|  | // Return value: |\
|  | // None. |\
|  | FPDF\_EXPORT void FPDF\_CALLCONV FPDF\_CloseDocument(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Function: FPDF\_DeviceToPage |\
|  | // Convert the screen coordinates of a point to page coordinates. |\
|  | // Parameters: |\
|  | // page - Handle to the page. Returned by FPDF\_LoadPage. |\
|  | // start\_x - Left pixel position of the display area in |\
|  | // device coordinates. |\
|  | // start\_y - Top pixel position of the display area in device |\
|  | // coordinates. |\
|  | // size\_x - Horizontal size (in pixels) for displaying the page. |\
|  | // size\_y - Vertical size (in pixels) for displaying the page. |\
|  | // rotate - Page orientation: |\
|  | // 0 (normal) |\
|  | // 1 (rotated 90 degrees clockwise) |\
|  | // 2 (rotated 180 degrees) |\
|  | // 3 (rotated 90 degrees counter-clockwise) |\
|  | // device\_x - X value in device coordinates to be converted. |\
|  | // device\_y - Y value in device coordinates to be converted. |\
|  | // page\_x - A pointer to a double receiving the converted X |\
|  | // value in page coordinates. |\
|  | // page\_y - A pointer to a double receiving the converted Y |\
|  | // value in page coordinates. |\
|  | // Return value: |\
|  | // Returns true if the conversion succeeds, and \|page\_x\| and \|page\_y\| |\
|  | // successfully receives the converted coordinates. |\
|  | // Comments: |\
|  | // The page coordinate system has its origin at the left-bottom corner |\
|  | // of the page, with the X-axis on the bottom going to the right, and |\
|  | // the Y-axis on the left side going up. |\
|  | // |\
|  | // NOTE: this coordinate system can be altered when you zoom, scroll, |\
|  | // or rotate a page, however, a point on the page should always have |\
|  | // the same coordinate values in the page coordinate system. |\
|  | // |\
|  | // The device coordinate system is device dependent. For screen device, |\
|  | // its origin is at the left-top corner of the window. However this |\
|  | // origin can be altered by the Windows coordinate transformation |\
|  | // utilities. |\
|  | // |\
|  | // You must make sure the start\_x, start\_y, size\_x, size\_y |\
|  | // and rotate parameters have exactly same values as you used in |\
|  | // the FPDF\_RenderPage() function call. |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV FPDF\_DeviceToPage(FPDF\_PAGE page, |\
|  | int start\_x, |\
|  | int start\_y, |\
|  | int size\_x, |\
|  | int size\_y, |\
|  | int rotate, |\
|  | int device\_x, |\
|  | int device\_y, |\
|  | double\* page\_x, |\
|  | double\* page\_y); |\
|  |  |\
|  | // Function: FPDF\_PageToDevice |\
|  | // Convert the page coordinates of a point to screen coordinates. |\
|  | // Parameters: |\
|  | // page - Handle to the page. Returned by FPDF\_LoadPage. |\
|  | // start\_x - Left pixel position of the display area in |\
|  | // device coordinates. |\
|  | // start\_y - Top pixel position of the display area in device |\
|  | // coordinates. |\
|  | // size\_x - Horizontal size (in pixels) for displaying the page. |\
|  | // size\_y - Vertical size (in pixels) for displaying the page. |\
|  | // rotate - Page orientation: |\
|  | // 0 (normal) |\
|  | // 1 (rotated 90 degrees clockwise) |\
|  | // 2 (rotated 180 degrees) |\
|  | // 3 (rotated 90 degrees counter-clockwise) |\
|  | // page\_x - X value in page coordinates. |\
|  | // page\_y - Y value in page coordinate. |\
|  | // device\_x - A pointer to an integer receiving the result X |\
|  | // value in device coordinates. |\
|  | // device\_y - A pointer to an integer receiving the result Y |\
|  | // value in device coordinates. |\
|  | // Return value: |\
|  | // Returns true if the conversion succeeds, and \|device\_x\| and |\
|  | // \|device\_y\| successfully receives the converted coordinates. |\
|  | // Comments: |\
|  | // See comments for FPDF\_DeviceToPage(). |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV FPDF\_PageToDevice(FPDF\_PAGE page, |\
|  | int start\_x, |\
|  | int start\_y, |\
|  | int size\_x, |\
|  | int size\_y, |\
|  | int rotate, |\
|  | double page\_x, |\
|  | double page\_y, |\
|  | int\* device\_x, |\
|  | int\* device\_y); |\
|  |  |\
|  | // Function: FPDFBitmap\_Create |\
|  | // Create a device independent bitmap (FXDIB). |\
|  | // Parameters: |\
|  | // width - The number of pixels in width for the bitmap. |\
|  | // Must be greater than 0. |\
|  | // height - The number of pixels in height for the bitmap. |\
|  | // Must be greater than 0. |\
|  | // alpha - A flag indicating whether the alpha channel is used. |\
|  | // Non-zero for using alpha, zero for not using. |\
|  | // Return value: |\
|  | // The created bitmap handle, or NULL if a parameter error or out of |\
|  | // memory. |\
|  | // Comments: |\
|  | // The bitmap always uses 4 bytes per pixel. The first byte is always |\
|  | // double word aligned. |\
|  | // |\
|  | // The byte order is BGRx (the last byte unused if no alpha channel) or |\
|  | // BGRA. |\
|  | // |\
|  | // The pixels in a horizontal line are stored side by side, with the |\
|  | // left most pixel stored first (with lower memory address). |\
|  | // Each line uses width \* 4 bytes. |\
|  | // |\
|  | // Lines are stored one after another, with the top most line stored |\
|  | // first. There is no gap between adjacent lines. |\
|  | // |\
|  | // This function allocates enough memory for holding all pixels in the |\
|  | // bitmap, but it doesn't initialize the buffer. Applications can use |\
|  | // FPDFBitmap\_FillRect() to fill the bitmap using any color. If the OS |\
|  | // allows it, this function can allocate up to 4 GB of memory. |\
|  | FPDF\_EXPORT FPDF\_BITMAP FPDF\_CALLCONV FPDFBitmap\_Create(int width, |\
|  | int height, |\
|  | int alpha); |\
|  |  |\
|  | // More DIB formats |\
|  | // Unknown or unsupported format. |\
|  | // All of the colors are listed in order of LSB to MSB. |\
|  | #defineFPDFBitmap\_Unknown0 |\
|  | // Gray scale bitmap, one byte per pixel. |\
|  | #defineFPDFBitmap\_Gray1 |\
|  | // 3 bytes per pixel, byte order: blue, green, red. |\
|  | #defineFPDFBitmap\_BGR2 |\
|  | // 4 bytes per pixel, byte order: blue, green, red, unused. |\
|  | #defineFPDFBitmap\_BGRx3 |\
|  | // 4 bytes per pixel, byte order: blue, green, red, alpha. |\
|  | // Pixel components are independent of alpha. |\
|  | #defineFPDFBitmap\_BGRA4 |\
|  | // 4 bytes per pixel, byte order: blue, green, red, alpha. |\
|  | // Pixel components are premultiplied by alpha. |\
|  | // Note that this is experimental and only supported when rendering with |\
|  | // \|FPDF\_RENDERER\_TYPE\| is set to \|FPDF\_RENDERERTYPE\_SKIA\|. |\
|  | #defineFPDFBitmap\_BGRA\_Premul5 |\
|  |  |\
|  | // Function: FPDFBitmap\_CreateEx |\
|  | // Create a device independent bitmap (FXDIB) |\
|  | // Parameters: |\
|  | // width - The number of pixels in width for the bitmap. |\
|  | // Must be greater than 0. |\
|  | // height - The number of pixels in height for the bitmap. |\
|  | // Must be greater than 0. |\
|  | // format - A number indicating for bitmap format, as defined |\
|  | // above. |\
|  | // first\_scan - A pointer to the first byte of the first line if |\
|  | // using an external buffer. If this parameter is NULL, |\
|  | // then a new buffer will be created. |\
|  | // stride - Number of bytes for each scan line. The value must |\
|  | // be 0 or greater. When the value is 0, |\
|  | // FPDFBitmap\_CreateEx() will automatically calculate |\
|  | // the appropriate value using \|width\| and \|format\|. |\
|  | // When using an external buffer, it is recommended for |\
|  | // the caller to pass in the value. |\
|  | // When not using an external buffer, it is recommended |\
|  | // for the caller to pass in 0. |\
|  | // Return value: |\
|  | // The bitmap handle, or NULL if parameter error or out of memory. |\
|  | // Comments: |\
|  | // Similar to FPDFBitmap\_Create function, but allows for more formats |\
|  | // and an external buffer is supported. The bitmap created by this |\
|  | // function can be used in any place that a FPDF\_BITMAP handle is |\
|  | // required. |\
|  | // |\
|  | // If an external buffer is used, then the caller should destroy the |\
|  | // buffer. FPDFBitmap\_Destroy() will not destroy the buffer. |\
|  | // |\
|  | // It is recommended to use FPDFBitmap\_GetStride() to get the stride |\
|  | // value. |\
|  | FPDF\_EXPORT FPDF\_BITMAP FPDF\_CALLCONV FPDFBitmap\_CreateEx(int width, |\
|  | int height, |\
|  | int format, |\
|  | void\* first\_scan, |\
|  | int stride); |\
|  |  |\
|  | // Function: FPDFBitmap\_GetFormat |\
|  | // Get the format of the bitmap. |\
|  | // Parameters: |\
|  | // bitmap - Handle to the bitmap. Returned by FPDFBitmap\_Create |\
|  | // or FPDFImageObj\_GetBitmap. |\
|  | // Return value: |\
|  | // The format of the bitmap. |\
|  | // Comments: |\
|  | // Only formats supported by FPDFBitmap\_CreateEx are supported by this |\
|  | // function; see the list of such formats above. |\
|  | FPDF\_EXPORT int FPDF\_CALLCONV FPDFBitmap\_GetFormat(FPDF\_BITMAP bitmap); |\
|  |  |\
|  | // Function: FPDFBitmap\_FillRect |\
|  | // Fill a rectangle in a bitmap. |\
|  | // Parameters: |\
|  | // bitmap - The handle to the bitmap. Returned by |\
|  | // FPDFBitmap\_Create. |\
|  | // left - The left position. Starting from 0 at the |\
|  | // left-most pixel. |\
|  | // top - The top position. Starting from 0 at the |\
|  | // top-most line. |\
|  | // width - Width in pixels to be filled. |\
|  | // height - Height in pixels to be filled. |\
|  | // color - A 32-bit value specifing the color, in 8888 ARGB |\
|  | // format. |\
|  | // Return value: |\
|  | // Returns whether the operation succeeded or not. |\
|  | // Comments: |\
|  | // This function sets the color and (optionally) alpha value in the |\
|  | // specified region of the bitmap. |\
|  | // |\
|  | // NOTE: If the alpha channel is used, this function does NOT |\
|  | // composite the background with the source color, instead the |\
|  | // background will be replaced by the source color and the alpha. |\
|  | // |\
|  | // If the alpha channel is not used, the alpha parameter is ignored. |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV FPDFBitmap\_FillRect(FPDF\_BITMAP bitmap, |\
|  | int left, |\
|  | int top, |\
|  | int width, |\
|  | int height, |\
|  | FPDF\_DWORD color); |\
|  |  |\
|  | // Function: FPDFBitmap\_GetBuffer |\
|  | // Get data buffer of a bitmap. |\
|  | // Parameters: |\
|  | // bitmap - Handle to the bitmap. Returned by FPDFBitmap\_Create |\
|  | // or FPDFImageObj\_GetBitmap. |\
|  | // Return value: |\
|  | // The pointer to the first byte of the bitmap buffer. |\
|  | // Comments: |\
|  | // The stride may be more than width \* number of bytes per pixel |\
|  | // |\
|  | // Applications can use this function to get the bitmap buffer pointer, |\
|  | // then manipulate any color and/or alpha values for any pixels in the |\
|  | // bitmap. |\
|  | // |\
|  | // Use FPDFBitmap\_GetFormat() to find out the format of the data. |\
|  | FPDF\_EXPORT void\* FPDF\_CALLCONV FPDFBitmap\_GetBuffer(FPDF\_BITMAP bitmap); |\
|  |  |\
|  | // Function: FPDFBitmap\_GetWidth |\
|  | // Get width of a bitmap. |\
|  | // Parameters: |\
|  | // bitmap - Handle to the bitmap. Returned by FPDFBitmap\_Create |\
|  | // or FPDFImageObj\_GetBitmap. |\
|  | // Return value: |\
|  | // The width of the bitmap in pixels. |\
|  | FPDF\_EXPORT int FPDF\_CALLCONV FPDFBitmap\_GetWidth(FPDF\_BITMAP bitmap); |\
|  |  |\
|  | // Function: FPDFBitmap\_GetHeight |\
|  | // Get height of a bitmap. |\
|  | // Parameters: |\
|  | // bitmap - Handle to the bitmap. Returned by FPDFBitmap\_Create |\
|  | // or FPDFImageObj\_GetBitmap. |\
|  | // Return value: |\
|  | // The height of the bitmap in pixels. |\
|  | FPDF\_EXPORT int FPDF\_CALLCONV FPDFBitmap\_GetHeight(FPDF\_BITMAP bitmap); |\
|  |  |\
|  | // Function: FPDFBitmap\_GetStride |\
|  | // Get number of bytes for each line in the bitmap buffer. |\
|  | // Parameters: |\
|  | // bitmap - Handle to the bitmap. Returned by FPDFBitmap\_Create |\
|  | // or FPDFImageObj\_GetBitmap. |\
|  | // Return value: |\
|  | // The number of bytes for each line in the bitmap buffer. |\
|  | // Comments: |\
|  | // The stride may be more than width \* number of bytes per pixel. |\
|  | FPDF\_EXPORT int FPDF\_CALLCONV FPDFBitmap\_GetStride(FPDF\_BITMAP bitmap); |\
|  |  |\
|  | // Function: FPDFBitmap\_Destroy |\
|  | // Destroy a bitmap and release all related buffers. |\
|  | // Parameters: |\
|  | // bitmap - Handle to the bitmap. Returned by FPDFBitmap\_Create |\
|  | // or FPDFImageObj\_GetBitmap. |\
|  | // Return value: |\
|  | // None. |\
|  | // Comments: |\
|  | // This function will not destroy any external buffers provided when |\
|  | // the bitmap was created. |\
|  | FPDF\_EXPORT void FPDF\_CALLCONV FPDFBitmap\_Destroy(FPDF\_BITMAP bitmap); |\
|  |  |\
|  | // Function: FPDF\_VIEWERREF\_GetPrintScaling |\
|  | // Whether the PDF document prefers to be scaled or not. |\
|  | // Parameters: |\
|  | // document - Handle to the loaded document. |\
|  | // Return value: |\
|  | // None. |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV |\
|  | FPDF\_VIEWERREF\_GetPrintScaling(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Function: FPDF\_VIEWERREF\_GetNumCopies |\
|  | // Returns the number of copies to be printed. |\
|  | // Parameters: |\
|  | // document - Handle to the loaded document. |\
|  | // Return value: |\
|  | // The number of copies to be printed. |\
|  | FPDF\_EXPORT int FPDF\_CALLCONV |\
|  | FPDF\_VIEWERREF\_GetNumCopies(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Function: FPDF\_VIEWERREF\_GetPrintPageRange |\
|  | // Page numbers to initialize print dialog box when file is printed. |\
|  | // Parameters: |\
|  | // document - Handle to the loaded document. |\
|  | // Return value: |\
|  | // The print page range to be used for printing. |\
|  | FPDF\_EXPORT FPDF\_PAGERANGE FPDF\_CALLCONV |\
|  | FPDF\_VIEWERREF\_GetPrintPageRange(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_VIEWERREF\_GetPrintPageRangeCount |\
|  | // Returns the number of elements in a FPDF\_PAGERANGE. |\
|  | // Parameters: |\
|  | // pagerange - Handle to the page range. |\
|  | // Return value: |\
|  | // The number of elements in the page range. Returns 0 on error. |\
|  | FPDF\_EXPORT size\_t FPDF\_CALLCONV |\
|  | FPDF\_VIEWERREF\_GetPrintPageRangeCount(FPDF\_PAGERANGE pagerange); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_VIEWERREF\_GetPrintPageRangeElement |\
|  | // Returns an element from a FPDF\_PAGERANGE. |\
|  | // Parameters: |\
|  | // pagerange - Handle to the page range. |\
|  | // index - Index of the element. |\
|  | // Return value: |\
|  | // The value of the element in the page range at a given index. |\
|  | // Returns -1 on error. |\
|  | FPDF\_EXPORT int FPDF\_CALLCONV |\
|  | FPDF\_VIEWERREF\_GetPrintPageRangeElement(FPDF\_PAGERANGE pagerange,size\_t index); |\
|  |  |\
|  | // Function: FPDF\_VIEWERREF\_GetDuplex |\
|  | // Returns the paper handling option to be used when printing from |\
|  | // the print dialog. |\
|  | // Parameters: |\
|  | // document - Handle to the loaded document. |\
|  | // Return value: |\
|  | // The paper handling option to be used when printing. |\
|  | FPDF\_EXPORT FPDF\_DUPLEXTYPE FPDF\_CALLCONV |\
|  | FPDF\_VIEWERREF\_GetDuplex(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Function: FPDF\_VIEWERREF\_GetName |\
|  | // Gets the contents for a viewer ref, with a given key. The value must |\
|  | // be of type "name". |\
|  | // Parameters: |\
|  | // document - Handle to the loaded document. |\
|  | // key - Name of the key in the viewer pref dictionary, |\
|  | // encoded in UTF-8. |\
|  | // buffer - Caller-allocate buffer to receive the key, or NULL |\
|  | // \- to query the required length. |\
|  | // length - Length of the buffer. |\
|  | // Return value: |\
|  | // The number of bytes in the contents, including the NULL terminator. |\
|  | // Thus if the return value is 0, then that indicates an error, such |\
|  | // as when \|document\| is invalid. If \|length\| is less than the required |\
|  | // length, or \|buffer\| is NULL, \|buffer\| will not be modified. |\
|  | FPDF\_EXPORT unsignedlong FPDF\_CALLCONV |\
|  | FPDF\_VIEWERREF\_GetName(FPDF\_DOCUMENT document, |\
|  | FPDF\_BYTESTRING key, |\
|  | char\* buffer, |\
|  | unsignedlong length); |\
|  |  |\
|  | // Function: FPDF\_CountNamedDests |\
|  | // Get the count of named destinations in the PDF document. |\
|  | // Parameters: |\
|  | // document - Handle to a document |\
|  | // Return value: |\
|  | // The count of named destinations. |\
|  | FPDF\_EXPORT FPDF\_DWORD FPDF\_CALLCONV |\
|  | FPDF\_CountNamedDests(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Function: FPDF\_GetNamedDestByName |\
|  | // Get a the destination handle for the given name. |\
|  | // Parameters: |\
|  | // document - Handle to the loaded document. |\
|  | // name - The name of a destination. |\
|  | // Return value: |\
|  | // The handle to the destination. |\
|  | FPDF\_EXPORT FPDF\_DEST FPDF\_CALLCONV |\
|  | FPDF\_GetNamedDestByName(FPDF\_DOCUMENT document, FPDF\_BYTESTRING name); |\
|  |  |\
|  | // Function: FPDF\_GetNamedDest |\
|  | // Get the named destination by index. |\
|  | // Parameters: |\
|  | // document - Handle to a document |\
|  | // index - The index of a named destination. |\
|  | // buffer - The buffer to store the destination name, |\
|  | // used as wchar\_t\*. |\
|  | // buflen \[in/out\] - Size of the buffer in bytes on input, |\
|  | // length of the result in bytes on output |\
|  | // or -1 if the buffer is too small. |\
|  | // Return value: |\
|  | // The destination handle for a given index, or NULL if there is no |\
|  | // named destination corresponding to \|index\|. |\
|  | // Comments: |\
|  | // Call this function twice to get the name of the named destination: |\
|  | // 1) First time pass in \|buffer\| as NULL and get buflen. |\
|  | // 2) Second time pass in allocated \|buffer\| and buflen to retrieve |\
|  | // \|buffer\|, which should be used as wchar\_t\*. |\
|  | // |\
|  | // If buflen is not sufficiently large, it will be set to -1 upon |\
|  | // return. |\
|  | FPDF\_EXPORT FPDF\_DEST FPDF\_CALLCONV FPDF\_GetNamedDest(FPDF\_DOCUMENT document, |\
|  | int index, |\
|  | void\* buffer, |\
|  | long\* buflen); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_GetXFAPacketCount |\
|  | // Get the number of valid packets in the XFA entry. |\
|  | // Parameters: |\
|  | // document - Handle to the document. |\
|  | // Return value: |\
|  | // The number of valid packets, or -1 on error. |\
|  | FPDF\_EXPORT int FPDF\_CALLCONV FPDF\_GetXFAPacketCount(FPDF\_DOCUMENT document); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_GetXFAPacketName |\
|  | // Get the name of a packet in the XFA array. |\
|  | // Parameters: |\
|  | // document - Handle to the document. |\
|  | // index - Index number of the packet. 0 for the first packet. |\
|  | // buffer - Buffer for holding the name of the XFA packet. |\
|  | // buflen - Length of \|buffer\| in bytes. |\
|  | // Return value: |\
|  | // The length of the packet name in bytes, or 0 on error. |\
|  | // |\
|  | // \|document\| must be valid and \|index\| must be in the range \[0, N), where N is |\
|  | // the value returned by FPDF\_GetXFAPacketCount(). |\
|  | // \|buffer\| is only modified if it is non-NULL and \|buflen\| is greater than or |\
|  | // equal to the length of the packet name. The packet name includes a |\
|  | // terminating NUL character. \|buffer\| is unmodified on error. |\
|  | FPDF\_EXPORT unsignedlong FPDF\_CALLCONV FPDF\_GetXFAPacketName( |\
|  | FPDF\_DOCUMENT document, |\
|  | int index, |\
|  | void\* buffer, |\
|  | unsignedlong buflen); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_GetXFAPacketContent |\
|  | // Get the content of a packet in the XFA array. |\
|  | // Parameters: |\
|  | // document - Handle to the document. |\
|  | // index - Index number of the packet. 0 for the first packet. |\
|  | // buffer - Buffer for holding the content of the XFA packet. |\
|  | // buflen - Length of \|buffer\| in bytes. |\
|  | // out\_buflen - Pointer to the variable that will receive the minimum |\
|  | // buffer size needed to contain the content of the XFA |\
|  | // packet. |\
|  | // Return value: |\
|  | // Whether the operation succeeded or not. |\
|  | // |\
|  | // \|document\| must be valid and \|index\| must be in the range \[0, N), where N is |\
|  | // the value returned by FPDF\_GetXFAPacketCount(). \|out\_buflen\| must not be |\
|  | // NULL. When the aforementioned arguments are valid, the operation succeeds, |\
|  | // and \|out\_buflen\| receives the content size. \|buffer\| is only modified if |\
|  | // \|buffer\| is non-null and long enough to contain the content. Callers must |\
|  | // check both the return value and the input \|buflen\| is no less than the |\
|  | // returned \|out\_buflen\| before using the data in \|buffer\|. |\
|  | FPDF\_EXPORT FPDF\_BOOL FPDF\_CALLCONV FPDF\_GetXFAPacketContent( |\
|  | FPDF\_DOCUMENT document, |\
|  | int index, |\
|  | void\* buffer, |\
|  | unsignedlong buflen, |\
|  | unsignedlong\* out\_buflen); |\
|  |  |\
|  | #ifdef PDF\_ENABLE\_V8 |\
|  | // Function: FPDF\_GetRecommendedV8Flags |\
|  | // Returns a space-separated string of command line flags that are |\
|  | // recommended to be passed into V8 via V8::SetFlagsFromString() |\
|  | // prior to initializing the PDFium library. |\
|  | // Parameters: |\
|  | // None. |\
|  | // Return value: |\
|  | // NUL-terminated string of the form "--flag1 --flag2". |\
|  | // The caller must not attempt to modify or free the result. |\
|  | FPDF\_EXPORT constchar\* FPDF\_CALLCONV FPDF\_GetRecommendedV8Flags(); |\
|  |  |\
|  | // Experimental API. |\
|  | // Function: FPDF\_GetArrayBufferAllocatorSharedInstance() |\
|  | // Helper function for initializing V8 isolates that will |\
|  | // use PDFium's internal memory management. |\
|  | // Parameters: |\
|  | // None. |\
|  | // Return Value: |\
|  | // Pointer to a suitable v8::ArrayBuffer::Allocator, returned |\
|  | // as void for C compatibility. |\
|  | // Notes: |\
|  | // Use is optional, but allows external creation of isolates |\
|  | // matching the ones PDFium will make when none is provided |\
|  | // via \|FPDF\_LIBRARY\_CONFIG::m\_pIsolate\|. |\
|  | // |\
|  | // Can only be called when the library is in an uninitialized or |\
|  | // destroyed state. |\
|  | FPDF\_EXPORT void\* FPDF\_CALLCONV FPDF\_GetArrayBufferAllocatorSharedInstance(); |\
|  | #endif// PDF\_ENABLE\_V8 |\
|  |  |\
|  | #ifdef PDF\_ENABLE\_XFA |\
|  | // Function: FPDF\_BStr\_Init |\
|  | // Helper function to initialize a FPDF\_BSTR. |\
|  | FPDF\_EXPORT FPDF\_RESULT FPDF\_CALLCONV FPDF\_BStr\_Init(FPDF\_BSTR\* bstr); |\
|  |  |\
|  | // Function: FPDF\_BStr\_Set |\
|  | // Helper function to copy string data into the FPDF\_BSTR. |\
|  | FPDF\_EXPORT FPDF\_RESULT FPDF\_CALLCONV FPDF\_BStr\_Set(FPDF\_BSTR\* bstr, |\
|  | constchar\* cstr, |\
|  | int length); |\
|  |  |\
|  | // Function: FPDF\_BStr\_Clear |\
|  | // Helper function to clear a FPDF\_BSTR. |\
|  | FPDF\_EXPORT FPDF\_RESULT FPDF\_CALLCONV FPDF\_BStr\_Clear(FPDF\_BSTR\* bstr); |\
|  | #endif// PDF\_ENABLE\_XFA |\
|  |  |\
|  | #ifdef \_\_cplusplus |\
|  | } |\
|  | #endif |\
|  |  |\
|  | #endif// PUBLIC\_FPDFVIEW\_H\_ |