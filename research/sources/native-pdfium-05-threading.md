Source: https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization
Title: Thread Safety and Synchronization | mshockwave/PdfiumAndroid | DeepWiki
Fetched: 2026-12-08T15:58:24.886Z

Index your code with Devin

[DeepWiki](https://deepwiki.com/)

[DeepWiki](https://deepwiki.com/)

[mshockwave/PdfiumAndroid](https://github.com/mshockwave/PdfiumAndroid "Open repository")

Index your code with

Devin
Edit WikiShare

Last indexed: 1 February 2026 ( [fe3e95](https://github.com/mshockwave/PdfiumAndroid/commits/fe3e952c))

- [Overview](https://deepwiki.com/mshockwave/PdfiumAndroid/1-overview)
- [Architecture Overview](https://deepwiki.com/mshockwave/PdfiumAndroid/1.1-architecture-overview)
- [Getting Started](https://deepwiki.com/mshockwave/PdfiumAndroid/1.2-getting-started)
- [Build System](https://deepwiki.com/mshockwave/PdfiumAndroid/2-build-system)
- [Gradle Configuration](https://deepwiki.com/mshockwave/PdfiumAndroid/2.1-gradle-configuration)
- [NDK Build Configuration](https://deepwiki.com/mshockwave/PdfiumAndroid/2.2-ndk-build-configuration)
- [Multi-Architecture Support](https://deepwiki.com/mshockwave/PdfiumAndroid/2.3-multi-architecture-support)
- [Maven Publishing](https://deepwiki.com/mshockwave/PdfiumAndroid/2.4-maven-publishing)
- [Java API Reference](https://deepwiki.com/mshockwave/PdfiumAndroid/3-java-api-reference)
- [PdfiumCore Class](https://deepwiki.com/mshockwave/PdfiumAndroid/3.1-pdfiumcore-class)
- [PdfDocument Class](https://deepwiki.com/mshockwave/PdfiumAndroid/3.2-pdfdocument-class)
- [Usage Examples](https://deepwiki.com/mshockwave/PdfiumAndroid/3.3-usage-examples)
- [JNI Implementation](https://deepwiki.com/mshockwave/PdfiumAndroid/4-jni-implementation)
- [Native Bridge Architecture](https://deepwiki.com/mshockwave/PdfiumAndroid/4.1-native-bridge-architecture)
- [Document Lifecycle Management](https://deepwiki.com/mshockwave/PdfiumAndroid/4.2-document-lifecycle-management)
- [Memory Management](https://deepwiki.com/mshockwave/PdfiumAndroid/4.3-memory-management)
- [Thread Safety and Synchronization](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization)
- [Page Loading and Rendering](https://deepwiki.com/mshockwave/PdfiumAndroid/4.5-page-loading-and-rendering)
- [Advanced Topics](https://deepwiki.com/mshockwave/PdfiumAndroid/5-advanced-topics)
- [Performance Profiling](https://deepwiki.com/mshockwave/PdfiumAndroid/5.1-performance-profiling)
- [Native Library Integration](https://deepwiki.com/mshockwave/PdfiumAndroid/5.2-native-library-integration)
- [Utility Headers](https://deepwiki.com/mshockwave/PdfiumAndroid/5.3-utility-headers)
- [Development Reference](https://deepwiki.com/mshockwave/PdfiumAndroid/6-development-reference)
- [Module Configuration](https://deepwiki.com/mshockwave/PdfiumAndroid/6.1-module-configuration)
- [Dependencies and Version Control](https://deepwiki.com/mshockwave/PdfiumAndroid/6.2-dependencies-and-version-control)
- [Building from Source](https://deepwiki.com/mshockwave/PdfiumAndroid/6.3-building-from-source)

Menu

# Thread Safety and Synchronization

Relevant source files

- [src/main/java/com/shockwave/pdfium/PdfDocument.java](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfDocument.java)
- [src/main/java/com/shockwave/pdfium/PdfiumCore.java](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java)
- [src/main/jni/src/mainJNILib.cpp](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp)

This document describes the thread safety mechanisms and synchronization strategies used in PdfiumAndroid to ensure safe concurrent access to PDF documents and the underlying Pdfium library. It covers both Java-level and native-level synchronization primitives and explains how they work together to prevent race conditions and data corruption.

For information about memory management and resource cleanup, see [4.3](https://deepwiki.com/mshockwave/PdfiumAndroid/4.3-memory-management). For details on document lifecycle management, see [4.2](https://deepwiki.com/mshockwave/PdfiumAndroid/4.2-document-lifecycle-management).

## Overview

PdfiumAndroid implements a two-tier synchronization strategy to handle concurrent access:

1. **Document-level synchronization** in Java using `PdfDocument.Lock` to protect per-document state
2. **Library-level synchronization** in native code using `sLibraryLock` to protect global Pdfium library initialization and destruction

These mechanisms work together to ensure thread-safe operation while allowing concurrent access to different PDF documents.

**Sources:** [src/main/jni/src/mainJNILib.cpp18-38](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L18-L38) [src/main/java/com/shockwave/pdfium/PdfDocument.java8](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfDocument.java#L8-L8) [src/main/java/com/shockwave/pdfium/PdfiumCore.java68-138](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L68-L138)

## Thread Safety Architecture

```
Native Layer

JNI Boundary

Java Layer

synchronized(doc1.Lock)

synchronized(doc2.Lock)

synchronized(doc1.Lock)

Mutex::Autolock

initLibraryIfNeed()

initLibraryIfNeed()

Application Thread 1

Application Thread 2

Application Thread 3

PdfiumCore

PdfDocument 1
Lock Object

PdfDocument 2
Lock Object

mainJNILib.cpp

sLibraryLock
android::Mutex

sLibraryReferenceCount
int counter

DocumentFile 1

DocumentFile 2

FPDF_InitLibrary()
FPDF_DestroyLibrary()
```

**Diagram: Synchronization Architecture** \- This diagram shows how threads synchronize at both the Java layer (per-document locks) and native layer (global library lock). Multiple threads can access different documents concurrently, but access to the same document is serialized.

**Sources:** [src/main/jni/src/mainJNILib.cpp18-38](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L18-L38) [src/main/java/com/shockwave/pdfium/PdfDocument.java8](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfDocument.java#L8-L8) [src/main/java/com/shockwave/pdfium/PdfiumCore.java68-138](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L68-L138)

## Document-Level Synchronization

### The PdfDocument.Lock Object

Each `PdfDocument` instance contains a dedicated lock object used for synchronizing all operations on that document:

[src/main/java/com/shockwave/pdfium/PdfDocument.java8](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfDocument.java#L8-L8)

```
public final Object Lock = new Object();
```

This lock is a standard Java monitor object used with the `synchronized` keyword. It protects access to:

- The native document pointer (`mNativeDocPtr`)
- The page pointer map (`mNativePagesPtr`)
- All Pdfium operations performed on the document or its pages

**Sources:** [src/main/java/com/shockwave/pdfium/PdfDocument.java8](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfDocument.java#L8-L8)

### Protected Operations

All public methods in `PdfiumCore` that operate on a document acquire the document's lock before proceeding:

| Method | Lines | Protected Resources |
| --- | --- | --- |
| `getPageCount()` | [68-71](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/68-71) | Document page count query |
| `openPage()` (single) | [73-79](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/73-79) | Page loading, `mNativePagesPtr` map insertion |
| `openPage()` (range) | [80-92](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/80-92) | Multiple page loading, `mNativePagesPtr` map insertions |
| `getPageWidth()` | [93-101](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/93-101) | Page pointer lookup, width calculation |
| `getPageHeight()` | [102-110](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/102-110) | Page pointer lookup, height calculation |
| `renderPage()` | [112-127](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/112-127) | Page pointer lookup, rendering operation |
| `closeDocument()` | [129-138](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/129-138) | Page closure iteration, document closure |

Example synchronization pattern from [src/main/java/com/shockwave/pdfium/PdfiumCore.java73-79](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L73-L79):

```
public long openPage(PdfDocument doc, int pageIndex){
    synchronized (doc.Lock){
        long pagePtr = nativeLoadPage(doc.mNativeDocPtr, pageIndex);
        doc.mNativePagesPtr.put(pageIndex, pagePtr);
        return pagePtr;
    }
}
```

This ensures that:

- Only one thread can load pages for a document at a time
- The `mNativePagesPtr` map is safely updated without concurrent modification
- Native operations on the same document are serialized

**Sources:** [src/main/java/com/shockwave/pdfium/PdfiumCore.java68-138](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L68-L138)

### Concurrent Access Model

```
"JNI Layer""PdfDocument 2""PdfDocument 1""Thread 2""Thread 1""JNI Layer""PdfDocument 2""PdfDocument 1""Thread 2""Thread 1""Concurrent access to different documents""Sequential access to same document""synchronized(doc1.Lock)""nativeLoadPage(doc1, 0)""synchronized(doc2.Lock)""nativeLoadPage(doc2, 0)""page pointer""page pointer""synchronized(doc1.Lock)""nativeRenderPage(...)""synchronized(doc1.Lock) - BLOCKS""render complete""synchronized(doc1.Lock) - ACQUIRED""nativeGetPageWidth(...)""width"
```

**Diagram: Document-Level Concurrency** \- Multiple threads can operate on different documents simultaneously, but operations on the same document are serialized through the document's lock.

**Sources:** [src/main/java/com/shockwave/pdfium/PdfiumCore.java73-127](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L73-L127)

## Library-Level Synchronization

### The sLibraryLock Mutex

The native layer uses an Android framework mutex to protect Pdfium library initialization and destruction:

[src/main/jni/src/mainJNILib.cpp18](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L18-L18)

```
static Mutex sLibraryLock;
```

This is an instance of `android::Mutex` from `<utils/Mutex.h>`, which provides POSIX mutex functionality. It protects the shared `sLibraryReferenceCount` variable and ensures that `FPDF_InitLibrary()` and `FPDF_DestroyLibrary()` are called safely.

**Sources:** [src/main/jni/src/mainJNILib.cpp12-18](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L12-L18)

### Library Initialization and Destruction

The library uses RAII-style automatic locking with `Mutex::Autolock`:

[src/main/jni/src/mainJNILib.cpp22-38](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L22-L38)

```
static void initLibraryIfNeed(){
    Mutex::Autolock lock(sLibraryLock);
    if(sLibraryReferenceCount == 0){
        LOGD("Init FPDF library");
        FPDF_InitLibrary(NULL);
    }
    sLibraryReferenceCount++;
}

static void destroyLibraryIfNeed(){
    Mutex::Autolock lock(sLibraryLock);
    sLibraryReferenceCount--;
    if(sLibraryReferenceCount == 0){
        LOGD("Destroy FPDF library");
        FPDF_DestroyLibrary();
    }
}
```

Key characteristics:

- `Mutex::Autolock` acquires the mutex on construction and releases it on destruction (RAII)
- The lock is held for the entire duration of the function
- The reference count is protected by the mutex
- Library initialization/destruction only occurs when the count transitions to/from zero

**Sources:** [src/main/jni/src/mainJNILib.cpp22-38](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L22-L38)

### DocumentFile Integration

Each `DocumentFile` instance participates in the library lifecycle through constructor and destructor calls:

[src/main/jni/src/mainJNILib.cpp56-72](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L56-L72)

```
DocumentFile() :  pdfDocument(NULL),
                  fileMappedBuffer(NULL) { initLibraryIfNeed(); }

~DocumentFile(){
    if(pdfDocument != NULL){
        FPDF_CloseDocument(pdfDocument);
    }

    if(fileMappedBuffer != NULL){
        munmap(fileMappedBuffer, fileSize);
    }

    destroyLibraryIfNeed();
}
```

This ensures:

- The Pdfium library is initialized before the first document is opened
- The library remains initialized as long as any document exists
- The library is cleanly destroyed after the last document is closed

**Sources:** [src/main/jni/src/mainJNILib.cpp56-72](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L56-L72)

## Reference Counting System

```
"Initial State
sLibraryReferenceCount = 0"

"new DocumentFile()
initLibraryIfNeed()
count: 0 → 1
FPDF_InitLibrary()"

"delete DocumentFile
destroyLibraryIfNeed()
count: N → N-1"

"delete DocumentFile
destroyLibraryIfNeed()
count: 1 → 0
FPDF_DestroyLibrary()"

Uninitialized

Initialized
```

**Diagram: Library Lifecycle State Machine** \- The Pdfium library transitions between uninitialized and initialized states based on the reference count. All transitions are protected by `sLibraryLock`.

**Sources:** [src/main/jni/src/mainJNILib.cpp18-72](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L18-L72)

### Reference Count Operations

| Operation | Function | Protected By | Effect |
| --- | --- | --- | --- |
| Document creation | `DocumentFile()` → `initLibraryIfNeed()` | `sLibraryLock` | Increment count; init library if count was 0 |
| Document destruction | `~DocumentFile()` → `destroyLibraryIfNeed()` | `sLibraryLock` | Decrement count; destroy library if count becomes 0 |

The reference counting mechanism ensures that:

- The expensive `FPDF_InitLibrary()` call only happens once, regardless of how many documents are opened
- The library remains initialized as long as any document is alive
- The library is properly destroyed when all documents are closed
- All operations are thread-safe even when documents are created/destroyed from multiple threads

**Sources:** [src/main/jni/src/mainJNILib.cpp20-38](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L20-L38)

## Thread Safety Guarantees

### What Is Protected

The synchronization mechanisms provide the following guarantees:

| Level | Mechanism | Protected Operations | Scope |
| --- | --- | --- | --- |
| **Document** | `PdfDocument.Lock` (Java monitor) | All operations on a single document: page loading, rendering, dimension queries, document closure | Per-document |
| **Library** | `sLibraryLock` (Android Mutex) | Pdfium library initialization and destruction, reference count manipulation | Global |

**Sources:** [src/main/jni/src/mainJNILib.cpp18-38](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L18-L38) [src/main/java/com/shockwave/pdfium/PdfDocument.java8](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfDocument.java#L8-L8) [src/main/java/com/shockwave/pdfium/PdfiumCore.java68-138](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L68-L138)

### Concurrent Access Scenarios

```
Serialized Access

Thread 1: openPage(doc1, 0)
Thread 2: openPage(doc1, 1)
→ Sequential via doc1.Lock

Thread 1: renderPage(doc1, ...)
Thread 2: getPageWidth(doc1, 0)
→ Sequential via doc1.Lock

Thread 1: closeDocument(doc1)
Thread 2: openPage(doc1, 0)
→ Sequential via doc1.Lock

Safe Concurrent Access

Thread 1: openPage(doc1, 0)
Thread 2: openPage(doc2, 0)

Thread 1: renderPage(doc1, ...)
Thread 2: renderPage(doc2, ...)

Thread 1: new DocumentFile()
Thread 2: delete DocumentFile()
```

**Diagram: Concurrency Patterns** \- Operations on different documents can run concurrently (green), while operations on the same document are serialized (yellow).

**Sources:** [src/main/java/com/shockwave/pdfium/PdfiumCore.java68-138](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L68-L138)

### What Is Not Protected

The following are **not** thread-safe and require external synchronization:

1. **PdfiumCore instance itself**: Multiple threads can safely call methods on the same `PdfiumCore` instance as long as they operate on different `PdfDocument` objects. However, the `mCurrentDpi` field [src/main/java/com/shockwave/pdfium/PdfiumCore.java36](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L36-L36) is not protected. If DPI changes are needed, they should be coordinated externally.

2. **FileDescriptor management**: Opening documents from the same `FileDescriptor` from multiple threads may cause issues at the OS level. File descriptor handling is delegated to Java and should be managed by the caller.

3. **Surface objects**: The Android `Surface` passed to `renderPage()` is not protected by PdfiumAndroid. If multiple threads render to the same `Surface`, external synchronization is required.

4. **Page pointer map**: While the `mNativePagesPtr` map in `PdfDocument` is protected by the document lock during updates, direct access to the map (e.g., via `hasPage()`) should still be performed while holding the document lock or with external synchronization.


**Sources:** [src/main/java/com/shockwave/pdfium/PdfiumCore.java36](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L36-L36) [src/main/java/com/shockwave/pdfium/PdfDocument.java14-15](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfDocument.java#L14-L15)

## Lock Ordering and Deadlock Prevention

The system uses a strict lock ordering hierarchy to prevent deadlocks:

```

Level 1: Application Code

Level 2: PdfDocument.Lock
Java monitor

Level 3: JNI Boundary

Level 4: sLibraryLock
Android Mutex

Level 5: Pdfium Library
```

**Diagram: Lock Ordering Hierarchy** \- Locks are always acquired in this order (top to bottom) and never in reverse, preventing circular wait conditions.

Lock acquisition rules:

1. Document locks (`PdfDocument.Lock`) are always acquired in the Java layer before crossing to JNI
2. The library lock (`sLibraryLock`) is only acquired in native code, never while holding a document lock
3. Document locks are never held across multiple documents simultaneously
4. The library lock is only held for very short durations (initialization/destruction operations)

This design ensures that:

- No circular dependencies exist between locks
- Document locks and library locks operate in different scopes
- Deadlocks are structurally impossible given the current architecture

**Sources:** [src/main/jni/src/mainJNILib.cpp22-38](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L22-L38) [src/main/java/com/shockwave/pdfium/PdfiumCore.java68-138](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L68-L138)

## Best Practices for Developers

### Application-Level Thread Safety

When using PdfiumAndroid in multi-threaded applications:

1. **Create separate PdfDocument instances for each document file** \- This allows concurrent operations on different documents.

2. **Do not share PdfDocument instances between threads without external synchronization** \- While individual operations are thread-safe, compound operations (e.g., "check if page is loaded, then render it") are not atomic.

3. **Coordinate Surface access** \- If rendering to the same `Surface` from multiple threads, use external synchronization to prevent overlapping render operations.

4. **Handle document lifecycle carefully** \- Ensure `closeDocument()` is called from a thread that won't race with other threads still using the document.


Example safe pattern:

```
// Thread 1
PdfDocument doc1 = pdfiumCore.newDocument(fd1);
pdfiumCore.openPage(doc1, 0);
pdfiumCore.renderPage(doc1, surface1, 0, ...);

// Thread 2 - different document, fully concurrent
PdfDocument doc2 = pdfiumCore.newDocument(fd2);
pdfiumCore.openPage(doc2, 0);
pdfiumCore.renderPage(doc2, surface2, 0, ...);
```

Example unsafe pattern (requires external synchronization):

```
// Thread 1
if (!doc.hasPage(5)) {
    pdfiumCore.openPage(doc, 5);  // Race condition: Thread 2 might open page 5 concurrently
}
```

**Sources:** [src/main/java/com/shockwave/pdfium/PdfiumCore.java59-138](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L59-L138) [src/main/java/com/shockwave/pdfium/PdfDocument.java15](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfDocument.java#L15-L15)

### Performance Considerations

The synchronization strategy impacts performance in the following ways:

| Aspect | Impact | Recommendation |
| --- | --- | --- |
| **Document lock contention** | Sequential access to same document can bottleneck high-concurrency scenarios | Use separate documents or coordinate access to minimize lock hold time |
| **Library initialization** | First document open is slower due to `FPDF_InitLibrary()`, protected by mutex | Pre-load a document if initialization latency is critical |
| **Lock granularity** | Document-level locking is coarse; entire operations are atomic | Operations like `renderPage()` should complete quickly to avoid blocking other threads |
| **Reference counting overhead** | Minimal overhead; mutex only held during count increment/decrement | Not a concern in practice |

**Sources:** [src/main/jni/src/mainJNILib.cpp22-38](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L22-L38) [src/main/java/com/shockwave/pdfium/PdfiumCore.java112-127](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L112-L127)

## Implementation Details

### Native Mutex Type

The native layer uses `android::Mutex` from the Android framework's utility library:

[src/main/jni/src/mainJNILib.cpp12-13](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L12-L13)

```
#include <utils/Mutex.h>
using namespace android;
```

This provides:

- POSIX pthread mutex semantics
- RAII support via `Mutex::Autolock`
- Debugging capabilities (when compiled with debug flags)
- Integration with Android's threading infrastructure

**Sources:** [src/main/jni/src/mainJNILib.cpp12-18](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L12-L18)

### Java Monitor Semantics

The `PdfDocument.Lock` object is a standard Java object used as a monitor:

- Uses JVM's built-in monitor implementation
- Provides reentrant lock semantics (same thread can acquire lock multiple times)
- Automatically released if an exception is thrown within synchronized block
- Supports `wait()`/`notify()` if needed in the future (currently unused)

**Sources:** [src/main/java/com/shockwave/pdfium/PdfDocument.java8](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfDocument.java#L8-L8)

### Synchronization Overhead

The synchronization mechanisms introduce minimal overhead:

- **Document lock**: JVM monitor lock/unlock is typically implemented with uncontended fast-path (biased locking)
- **Library lock**: `Mutex::Autolock` only used during document creation/destruction, not hot path
- **Reference counting**: Simple integer increment/decrement under lock, negligible cost

In typical usage patterns (rendering pages from a small number of documents), synchronization overhead is insignificant compared to PDF decoding and rendering costs.

**Sources:** [src/main/jni/src/mainJNILib.cpp22-38](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/jni/src/mainJNILib.cpp#L22-L38) [src/main/java/com/shockwave/pdfium/PdfiumCore.java68-138](https://github.com/mshockwave/PdfiumAndroid/blob/fe3e952c/src/main/java/com/shockwave/pdfium/PdfiumCore.java#L68-L138)

Dismiss

Refresh this wiki

Enter email to refresh

### On this page

- [Thread Safety and Synchronization](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#thread-safety-and-synchronization)
- [Overview](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#overview)
- [Thread Safety Architecture](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#thread-safety-architecture)
- [Document-Level Synchronization](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#document-level-synchronization)
- [The PdfDocument.Lock Object](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#the-pdfdocumentlock-object)
- [Protected Operations](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#protected-operations)
- [Concurrent Access Model](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#concurrent-access-model)
- [Library-Level Synchronization](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#library-level-synchronization)
- [The sLibraryLock Mutex](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#the-slibrarylock-mutex)
- [Library Initialization and Destruction](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#library-initialization-and-destruction)
- [DocumentFile Integration](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#documentfile-integration)
- [Reference Counting System](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#reference-counting-system)
- [Reference Count Operations](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#reference-count-operations)
- [Thread Safety Guarantees](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#thread-safety-guarantees)
- [What Is Protected](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#what-is-protected)
- [Concurrent Access Scenarios](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#concurrent-access-scenarios)
- [What Is Not Protected](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#what-is-not-protected)
- [Lock Ordering and Deadlock Prevention](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#lock-ordering-and-deadlock-prevention)
- [Best Practices for Developers](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#best-practices-for-developers)
- [Application-Level Thread Safety](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#application-level-thread-safety)
- [Performance Considerations](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#performance-considerations)
- [Implementation Details](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#implementation-details)
- [Native Mutex Type](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#native-mutex-type)
- [Java Monitor Semantics](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#java-monitor-semantics)
- [Synchronization Overhead](https://deepwiki.com/mshockwave/PdfiumAndroid/4.4-thread-safety-and-synchronization#synchronization-overhead)

Ask Devin about mshockwave/PdfiumAndroid

Ask