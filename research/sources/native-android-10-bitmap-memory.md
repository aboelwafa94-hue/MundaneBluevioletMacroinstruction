Source: https://developer.android.com/topic/performance/memory/guide/bitmaps
Title: Bitmaps and memory  |  App quality  |  Android Developers
Fetched: 2026-12-08T15:58:45.999Z

[Skip to main content](https://developer.android.com/topic/performance/memory/guide/bitmaps#main-content)

[![Android Developers](https://www.gstatic.com/devrel-devsite/prod/v120d3c4e276f271b79aaf2dcc89d85cd9db6e92c926faacb6ab914495e98c4d6/android/images/lockup.png)](https://developer.android.com/)

`/`

Language

- [English](https://developer.android.com/topic/performance/memory/guide/bitmaps)
- [Deutsch](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=de)
- [Español – América Latina](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=es-419)
- [Français](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=fr)
- [Indonesia](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=id)
- [Italiano](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=it)
- [Polski](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=pl)
- [Português – Brasil](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=pt-br)
- [Tiếng Việt](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=vi)
- [Türkçe](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=tr)
- [Русский](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=ru)
- [עברית](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=he)
- [العربيّة](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=ar)
- [فارسی](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=fa)
- [हिंदी](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=hi)
- [বাংলা](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=bn)
- [ภาษาไทย](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=th)
- [中文 – 简体](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=zh-cn)
- [中文 – 繁體](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=zh-tw)
- [日本語](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=ja)
- [한국어](https://developer.android.com/topic/performance/memory/guide/bitmaps?hl=ko)

[Android Studio](https://developer.android.com/studio)

[Sign in](https://developer.android.com/_d/signin?continue=https%3A%2F%2Fdeveloper.android.com%2Ftopic%2Fperformance%2Fmemory%2Fguide%2Fbitmaps&prompt=select_account)

- [App quality](https://developer.android.com/quality)

- On this page
- [Bitmap configurations and pixel data](https://developer.android.com/topic/performance/memory/guide/bitmaps#bitmap-configs)
- [Heap bitmaps vs. shared bitmaps](https://developer.android.com/topic/performance/memory/guide/bitmaps#heap-vs-shared-bitmaps)
  - [Heap bitmaps (native heap)](https://developer.android.com/topic/performance/memory/guide/bitmaps#heap-bitmaps-native)
  - [Shared bitmaps (ashmem/memfd)](https://developer.android.com/topic/performance/memory/guide/bitmaps#shared-bitmaps)
- [Mutable vs. immutable bitmaps](https://developer.android.com/topic/performance/memory/guide/bitmaps#mutable-vs-immutable-bitmaps)
- [Efficient bitmap handling](https://developer.android.com/topic/performance/memory/guide/bitmaps#efficient-bitmap)
  - [Bitmap pooling and reuse](https://developer.android.com/topic/performance/memory/guide/bitmaps#bitmap-pooling)
  - [Hardware bitmaps](https://developer.android.com/topic/performance/memory/guide/bitmaps#hardware-bitmaps)
- [Common bitmap memory pitfalls](https://developer.android.com/topic/performance/memory/guide/bitmaps#common-bitmap-pitfalls)
  - [Decoding overscaled bitmaps](https://developer.android.com/topic/performance/memory/guide/bitmaps#overscaled-bitmaps)
  - [High concurrent retention from parallel decoding](https://developer.android.com/topic/performance/memory/guide/bitmaps#parallel-decoding-spikes)
  - [Unrecycled transient bitmaps in frame-processing loops](https://developer.android.com/topic/performance/memory/guide/bitmaps#unrecycled-frame-loop-bitmaps)
- [Hands-on exercise: bitmap exploration](https://developer.android.com/topic/performance/memory/guide/bitmaps#hands-on-exercise-bitmap-exploration)
  - [1\. Measuring with dumpsys meminfo](https://developer.android.com/topic/performance/memory/guide/bitmaps#measuring-dumpsys-meminfo)
  - [2\. Bitmaps in AHAT](https://developer.android.com/topic/performance/memory/guide/bitmaps#bitmaps-ahat)
  - [3\. Bitmap tracks in Perfetto](https://developer.android.com/topic/performance/memory/guide/bitmaps#bitmap-tracks-perfetto)
- [System app challenges](https://developer.android.com/topic/performance/memory/guide/bitmaps#system-app-challenges)
- [Next steps](https://developer.android.com/topic/performance/memory/guide/bitmaps#next-steps)

- [Android Developers](https://developer.android.com/)
- [Design & Plan](https://developer.android.com/design)
- [App quality](https://developer.android.com/quality)
- [Technical quality](https://developer.android.com/quality/technical)

Was this helpful?

# Bitmaps and memory    Stay organized with collections      Save and categorize content based on your preferences.

- On this page
- [Bitmap configurations and pixel data](https://developer.android.com/topic/performance/memory/guide/bitmaps#bitmap-configs)
- [Heap bitmaps vs. shared bitmaps](https://developer.android.com/topic/performance/memory/guide/bitmaps#heap-vs-shared-bitmaps)
  - [Heap bitmaps (native heap)](https://developer.android.com/topic/performance/memory/guide/bitmaps#heap-bitmaps-native)
  - [Shared bitmaps (ashmem/memfd)](https://developer.android.com/topic/performance/memory/guide/bitmaps#shared-bitmaps)
- [Mutable vs. immutable bitmaps](https://developer.android.com/topic/performance/memory/guide/bitmaps#mutable-vs-immutable-bitmaps)
- [Efficient bitmap handling](https://developer.android.com/topic/performance/memory/guide/bitmaps#efficient-bitmap)
  - [Bitmap pooling and reuse](https://developer.android.com/topic/performance/memory/guide/bitmaps#bitmap-pooling)
  - [Hardware bitmaps](https://developer.android.com/topic/performance/memory/guide/bitmaps#hardware-bitmaps)
- [Common bitmap memory pitfalls](https://developer.android.com/topic/performance/memory/guide/bitmaps#common-bitmap-pitfalls)
  - [Decoding overscaled bitmaps](https://developer.android.com/topic/performance/memory/guide/bitmaps#overscaled-bitmaps)
  - [High concurrent retention from parallel decoding](https://developer.android.com/topic/performance/memory/guide/bitmaps#parallel-decoding-spikes)
  - [Unrecycled transient bitmaps in frame-processing loops](https://developer.android.com/topic/performance/memory/guide/bitmaps#unrecycled-frame-loop-bitmaps)
- [Hands-on exercise: bitmap exploration](https://developer.android.com/topic/performance/memory/guide/bitmaps#hands-on-exercise-bitmap-exploration)
  - [1\. Measuring with dumpsys meminfo](https://developer.android.com/topic/performance/memory/guide/bitmaps#measuring-dumpsys-meminfo)
  - [2\. Bitmaps in AHAT](https://developer.android.com/topic/performance/memory/guide/bitmaps#bitmaps-ahat)
  - [3\. Bitmap tracks in Perfetto](https://developer.android.com/topic/performance/memory/guide/bitmaps#bitmap-tracks-perfetto)
- [System app challenges](https://developer.android.com/topic/performance/memory/guide/bitmaps#system-app-challenges)
- [Next steps](https://developer.android.com/topic/performance/memory/guide/bitmaps#next-steps)

Bitmap objects are often the largest single contributors to an application's
memory footprint. Whether it's app icons, notification images, or media content,
inefficient bitmap handling can quickly lead to Out-Of-Memory (OOM) errors and
system-wide memory pressure.

## Bitmap configurations and pixel data

The amount of memory a bitmap consumes is primarily determined by its
**dimensions** (width × height) and its **configuration** (`Bitmap.Config`).

The configuration defines how many bytes are used to represent each pixel:

| Configuration | Bytes per Pixel | Description |
| --- | --- | --- |
| `ALPHA_8` | 1 | Only alpha (transparency) channel. Useful for masks. |
| `RGB_565` | 2 | Red (5 bits), Green (6 bits), Blue (5 bits). No alpha. Good for opaque images where high color fidelity isn't critical. |
| `ARGB_8888` | 4 | Alpha, Red, Green, Blue (8 bits each). Default and most common. |
| `RGBA_F16` | 8 | Half-precision floating point. Used for wide-gamut and HDR content. |
| `HARDWARE` | N/A | Stored in graphics memory (gralloc/DMABuf). See [Hardware Bitmaps](https://developer.android.com/topic/performance/memory/guide/bitmaps#hardware-bitmaps). |

**Memory Formula:**`Memory (Bytes) = Width × Height × Bytes Per Pixel`

For example, a full-screen image on a 1080p device (1920x1080) in `ARGB_8888`
takes: 1920 × 1080 × 4 bytes = 8,294,400 bytes (≈ 7.9 MiB, where 1 MiB = 1,024
KiB = 1,048,576 bytes).

## Heap bitmaps vs. shared bitmaps

### Heap bitmaps (native heap)

In modern Android (8.0+), bitmap pixel data is stored in the **Native Heap**,
while only a small wrapper object resides in the Java heap.

When an app needs to present an image, it is usually decoded from a compressed
image file into a Bitmap and stored in the heap.

### Shared bitmaps (ashmem/memfd)

When a bitmap is transferred between processes (e.g., via Binder to SystemUI
for a notification), Android avoids copying the pixel data by using **shared**
**memory** (`ashmem` or `memfd`).

A `Bitmap` instance can be copied to shared memory explicitly by calling
[`Bitmap.asShared()`](https://developer.android.com/reference/android/graphics/Bitmap#asShared()),
or implicitly if a `Bitmap` is put inside a `Parcel` (typically by adding the
Bitmap to a `Parcelable` such as a `Bundle`) and sent over Binder IPC.

When a shared Bitmap is sent over Binder IPC, the pixel data itself is not
copied, but rather a file descriptor referencing a shared memory region is
duplicated to the recipient process. The underlying memory region may be shared
between multiple process, and is not freed until all file descriptors
referencing it have been closed.

## Mutable vs. immutable bitmaps

- **Mutable Bitmaps**: Can be modified after creation (e.g., via a `Canvas`).
They always require their own private memory allocation. If a mutable Bitmap
is copied, a deep copy (second copy of all pixel data) must be made.
- **Immutable Bitmaps**: Cannot be changed. This allows for optimizations like
sharing the same underlying memory buffer between different `Bitmap`
instances. Bitmaps loaded from APK resources (`BitmapFactory`) are typically
immutable.

## Efficient bitmap handling

### Bitmap pooling and reuse

Allocating and deallocating bitmaps frequently causes **allocation churn**,
which forces the GC to run constantly. Common image loading libraries use a
**Bitmap Pool**.

Google recommends **[Glide](https://github.com/bumptech/glide)** as the solution
for Java-based applications, and **[Coil](https://github.com/coil-kt/coil)** for
Kotlin-based applications (especially when using Jetpack Compose).

When a bitmap is no longer needed, instead of letting it be GC'd, the app calls
`bitmap.recycle()` or returns it to a pool. The next time a bitmap of the same
dimensions and configuration is needed, the pool provides the existing buffer,
avoiding a new allocation.

### Hardware bitmaps

`Bitmap.Config.HARDWARE` allows you to store pixel data directly in **graphics**
**memory** (DMABuf).

- **Pros**:

  - **Memory Savings**: Doesn't use application or native heap; uses GPU
    memory. Often Bitmaps shown in an app's UI need to be copied to GPU
    memory anyway, so this saves that copy operation and the added memory
    cost.
  - **Performance**: Extremely fast to draw because the data is already on
    the GPU.
- **Cons**:

  - **Immutable**: Hardware bitmaps cannot be modified.
  - **Read-back is slow**: Accessing pixels from the CPU (e.g.,
    `getPixel()`) is very expensive.
  - **Attribution**: Harder to track in standard tools like AHAT (see
    below).

## Common bitmap memory pitfalls

Even when you use modern bitmap configurations, several recurring patterns in
how you decode and schedule bitmaps can cause large memory spikes.

### Decoding overscaled bitmaps

A full-resolution 4000 × 3000 pixel photo takes 48,000,000 bytes (about
45.8 MiB) in `ARGB_8888`. Decoding that full image only to render it inside a
200 × 150 pixel thumbnail wastes over 99% of the allocated pixel buffer.

When you decode images directly with [`ImageDecoder`](https://developer.android.com/reference/android/graphics/ImageDecoder) or
[`BitmapFactory`](https://developer.android.com/reference/android/graphics/BitmapFactory), downsample during the decode pass to match
the target view dimensions using `ImageDecoder.setTargetSize()` or
`BitmapFactory.Options.inSampleSize`. Image loading libraries like Glide and
Coil perform this downsampling automatically when you provide a bounded target
view size.

For example, when decoding a bitmap with [`ImageDecoder`](https://developer.android.com/reference/android/graphics/ImageDecoder), pass
an [`OnHeaderDecodedListener`](https://developer.android.com/reference/android/graphics/ImageDecoder.OnHeaderDecodedListener) that scales the
output dimensions down to your target view size:

```
val source = ImageDecoder.createSource(resources, R.drawable.high_res_photo)
val bitmap = ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
    val scale = minOf(
        targetWidth.toFloat() / info.size.width,
        targetHeight.toFloat() / info.size.height,
        1f,
    )
    if (scale < 1f) {
        decoder.setTargetSize(
            (info.size.width * scale).roundToInt().coerceAtLeast(1),
            (info.size.height * scale).roundToInt().coerceAtLeast(1),
        )
    }
}
```

### High concurrent retention from parallel decoding

Even when individual bitmaps are properly sized and short-lived, decoding many
images in parallel can cause severe memory spikes. For example, if an organizer
or gallery screen dispatches 30 tasks on an unbounded thread pool to decode
icons or thumbnails simultaneously, all 30 uncompressed pixel buffers and
decoder scratch buffers occupy RAM at the same time.

This **high concurrent retention** drives up peak native heap footprint and can
trigger `lmkd` kills before the batch finishes. Bound your decode concurrency
with a limited thread pool, semaphore, or coroutine dispatcher such as
`Dispatchers.IO.limitedParallelism(2)` so only a few bitmaps decode in flight
at once.

### Unrecycled transient bitmaps in frame-processing loops

In Android 8.0 and higher, the Java `Bitmap` wrapper object takes only about 56
bytes on the Java heap, while its pixel buffer lives in the native heap and can
take several megabytes. You can verify this split in the Android Studio Memory
Profiler or [AHAT](https://developer.android.com/topic/performance/memory/guide/bitmaps#bitmaps-ahat), where each `Bitmap` instance shows a ~56-byte
shallow Java size alongside its multi-megabyte native size, and in
[`dumpsys meminfo`](https://developer.android.com/topic/performance/memory/guide/bitmaps#measuring-dumpsys-meminfo) under `Native Allocations`
(`Bitmap (malloced)`).

High-frequency pipelines such as camera frame analysis, OCR, or ML inference
loops often allocate a new bitmap on every frame by calling
`ImageProxy.toBitmap()` and `Bitmap.createBitmap()` for rotation or cropping.
Dropping references to superseded frames without recycling them can balloon
native memory. The tiny Java wrappers barely increase Java heap occupancy, so
they don't trigger garbage collection quickly enough to prevent hundreds of
megabytes of native pixel buffers from accumulating before
`NativeAllocationRegistry` reclaims them.

When you process frames in a tight loop, reuse pre-allocated buffers if
possible, or call `bitmap.recycle()` explicitly on transient intermediate
bitmaps as soon as each frame finishes processing.

## Hands-on exercise: bitmap exploration

We will use the **BitmapLab** sample app to explore these concepts.

### 1. Measuring with `dumpsys meminfo`

Launch **BitmapLab** and tap **ALLOCATE 10MB ARGB\_8888**. Then run:

```
adb shell dumpsys meminfo -s com.android.bitmaplab
```

On modern Android versions, look for the **Native Allocations** section. These
provide much better attribution for bitmaps than the generic **App Summary**:

```
 Native Allocations
                         Count                       Total(kB)
                        ------                         ------
   Bitmap (malloced):        1                          10240  # <--- 10MB Bitmap data!
Bitmap (nonmalloced):        0                              0
```

- **Bitmap (malloced)**: Bitmaps allocated in the process's native heap. This
is where most standard bitmaps live in Android 8.0+.
- **Bitmap (nonmalloced)**: Bitmaps that use specialized memory like
**Hardware Bitmaps** or **Shared Bitmaps** (via `ashmem` or `memfd`).

If you allocate a **Shared Bitmap** in **BitmapLab**, you will see it reflected
in `Bitmap (nonmalloced)`:

```
 Native Allocations
                         Count                       Total(kB)
                        ------                         ------
   Bitmap (malloced):        1                          10240
Bitmap (nonmalloced):        1                          10240  # <--- Shared Bitmap!
```

#### Shared bitmaps tracking

On some Android versions and kernel configurations, `dumpsys meminfo` also
provides high-resolution tracking for bitmaps that are mapped into the process's
address space via file descriptors.

By default, shared bitmaps use a generic name ("bitmap"). To enable detailed
attribution and unique bitmap tracking (identifying shared bitmaps across
different processes), you must enable the following system property:

```
adb shell setprop debug.hwui.bitmap_ashmem_long_name true
```

When enabled, the ashmem regions in `/proc/<pid>/smaps` will have more
descriptive names. `meminfo` will take advantage of that, and the results will
look like this:

```
 Shared Bitmaps
                         Count                       Size(KB)
                        ------                         ------
              Mapped:        1                          10240
              Unique:        1                          10240
```

- **Mapped**: The total size of all bitmap-related memory mappings.
- **Unique**: The size of bitmaps only considering uniques (i.e. two or
more mappings of the same underlying shared Bitmap pixel data count only
once).

### 2. Bitmaps in AHAT

AHAT provides excellent visualization for Bitmaps.

1. In **BitmapLab**, allocate a few bitmaps.
2. Capture a heap dump with the `-b` flag (to include native bitmap data):








```
adb shell am dumpheap -b png com.android.bitmaplab /data/local/tmp/bitmaps.hprof
adb pull /data/local/tmp/bitmaps.hprof .
ahat bitmaps.hprof
```

3. Open `localhost:7100` and look for the **Bitmaps** link in the sidebar or
search for the `Bitmap` class.

4. AHAT will actually render the bitmaps in the browser, making it easy to
identify which images are hogging memory.


![AHAT displaying rendered bitmaps](https://developer.android.com/static/topic/performance/memory/guide/images/bitmaps/ahat-bitmaps.png)

### 3. Bitmap tracks in Perfetto

Perfetto can track bitmap allocations and counts over time. These counters are
emitted by the Android framework when the **gfx** atrace category is enabled for
a specific application.

1. Start a trace. You must include the `gfx` category and target the specific
app package using the `-a` flag:








```
external/perfetto/tools/record_android_trace -o bitmaps.perfetto-trace \
       -t 15s -b 64mb view gfx dalvik am res memory -a com.android.bitmaplab
```

2. In **BitmapLab**, tap **Allocate** and **Clear** buttons repeatedly.

3. Also tap **Parcel/Unparcel Bitmap**.

4. Analyze the trace in [ui.perfetto.dev](https://ui.perfetto.dev/).


In the process section for `com.android.bitmaplab`, you will see:
\\* **Bitmap Count**: A counter showing the number of active bitmaps.
\\* **Bitmap Memory**: A counter showing the total bytes used by bitmaps.

#### High-level slices (Perfetto SDK)

**BitmapLab** also uses the **Perfetto SDK** to emit high-level slices for
bitmap operations. Search for `BitmapLab_` in the trace to find:
\\* `BitmapLab_parcelUnparcel`: Slices covering the parceling and unparceling
logic.
\\* `BitmapLab_postNotification`: Slices covering the notification posting
flow.

#### Tracking notification flows

When you tap **Post Notification**, the app creates a notification containing
the current bitmap and sends it to the system. The framework code responsible
for this emits Perfetto slices with flow events connecting the parceling
(writing the bitmap to a Parcel to be sent over Binder IPC) and unparceling
(reading the bitmap from a Parcel on the receiving end).

In the screenshot below you can see the app parceling the large bitmap to be
used in a Binder transaction to post the notification, and the corresponding
unparceling in the `system_server` process.

![Perfetto showing a flow from BitmapLab to system_server via Notification](https://developer.android.com/static/topic/performance/memory/guide/images/bitmaps/perfetto-flow.png)

Using Perfetto you can even follow the same notification bitmap as it further
propagates across threads and processes, for instance from a binder thread in
`system_server` (which implements the `INotificationManager` Binder server) to
`system_server` worker threads that might then forward the same bitmap to
`com.android.systemui` to be shown in the notifications shade.

## System app challenges

System apps like **SystemUI** (Notifications) and **Launcher** face unique
challenges:

1. **Unbounded Content**: Notifications and Widgets can be numerous. If each
one holds a large bitmap, the system can quickly run out of memory.
2. **Duplication**: The same app icon might be held in Launcher's cache,
SystemUI's notification area, and the Settings app.
3. **Sharing via Hardware Buffers**: To mitigate this, system components are
moving toward a centralized "image offload" service that shares
`HardwareBuffer` instances across processes.
4. **DMABuf Attribution**: Hardware bitmaps save heap space but use DMABuf
memory, which is harder to attribute to a specific process in standard
memory tools.

Use `adb shell dmabuf_dump` to see system-wide DMABuf allocations. This tool
provides a per-process breakdown of buffers:








```
    droid.bitmaplab:19562
                     Name              Rss              Pss         nr_procs            Inode               Exporter
                <unknown>          3840 kB          1280 kB                3             3397              virtio_gpu
                   system            12 kB             4 kB                3             3398                  system
                <unknown>          3840 kB          1920 kB                2             3399              virtio_gpu
                   system            12 kB             6 kB                2             3400                  system
            PROCESS TOTAL         11556 kB          5136 kB
```



   - **RSS**: The total size of the buffer if it is mapped in the process.
   - **Pss**: The proportional size (RSS divided by the number of processes
     sharing the buffer). This is the best metric for accounting.
   - **nr\_procs**: The number of processes currently holding a reference to
     this buffer.
   - **Exporter**: The driver that allocated the buffer (e.g., `virtio_gpu`
     on Cuttlefish, or a vendor-specific Ion/DMA-BUF heap on hardware).

You can also use `adb shell dmabuf_dump -b` for a summary of all buffers and
total system-wide DMA-BUF usage.

## Next steps

For app-level guidance on container-bound downsampling, adaptive cache sizing,
and foreground-service cache cleanup, see
[Optimize bitmap memory](https://developer.android.com/topic/performance/memory/bitmaps).

* * *

**[← Java](https://developer.android.com/topic/performance/memory/guide/java-memory) \| [↑ Up](https://developer.android.com/topic/performance/memory/guide) \| [Native →](https://developer.android.com/topic/performance/memory/guide/native-memory)**

Was this helpful?

No recommendations at this time.

Try [signing in](https://developer.android.com/topic/performance/memory/guide/bitmaps#) to your Google account.

Content and code samples on this page are subject to the licenses described in the [Content License](https://developer.android.com/license). Java and OpenJDK are trademarks or registered trademarks of Oracle and/or its affiliates.

Last updated 2026-12-05 UTC.




\[\[\["Easy to understand","easyToUnderstand","thumb-up"\],\["Solved my problem","solvedMyProblem","thumb-up"\],\["Other","otherUp","thumb-up"\]\],\[\["Missing the information I need","missingTheInformationINeed","thumb-down"\],\["Too complicated / too many steps","tooComplicatedTooManySteps","thumb-down"\],\["Out of date","outOfDate","thumb-down"\],\["Samples / code issue","samplesCodeIssue","thumb-down"\],\["Other","otherDown","thumb-down"\]\],\["Last updated 2026-12-05 UTC."\],\[\],\[\]\]