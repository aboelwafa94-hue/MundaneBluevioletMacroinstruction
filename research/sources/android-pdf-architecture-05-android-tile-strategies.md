Source: https://www.nutrient.io/blog/rendering-pdfs-on-android
Title: Rendering PDFs on Android
Fetched: 2026-12-08T15:58:14.248Z

Search

ASK AI

SEARCH CODE EXAMPLES

RESULTS

ASK AI ASSISTANT

[Nutrient home](https://www.nutrient.io/)

[Contact Sales](https://www.nutrient.io/contact-sales/)

![Rendering PDFs on Android](https://www.nutrient.io/_astro/article-header.DUA-vbRe_1m25XU.webp)

Summary

This technical deep dive explains how the Nutrient Android PDF SDK optimizes PDF rendering for smooth user experience through multi-resolution strategies and tiled rendering. The system uses low-resolution images for initial display, high-resolution for visible pages, and grid-based tile rendering for zoomed content, managing memory efficiently through bitmap pooling and recycling to prevent heap overflow issues.

When building a PDF framework for mobile devices, one of the most important things is user experience, and one of the key factors in delivering a slick user experience is how performant the rendering is. Our [Android PDF SDK](https://www.nutrient.io/sdk/android/) is optimized for performance to provide the best possible rendering experience.This article will explain the processes we utilize in our framework on the Android side. The examples will be semi-technical, providing some code, but mostly discussing the UX part of the process and the things we pay attention to when implementing it.

## [Copy link to this section](https://www.nutrient.io/blog/rendering-pdfs-on-android/\#how-we-render-pdfs) How we render PDFs

Our PDF rendering is performed in the core (C++) and shared between iOS and Android. What you need to provide from the Android side is context, the page index of the target page, the width and height of the desired bitmap, and the rendering configuration (`PageRenderConfiguration`). The configuration allows you to do things like render specific regions of the page, get the image in grayscale, invert colors, and cache the bitmap:

```
fun renderPageToBitmap(

  context: Context,

  pageIndex: Int,

  width: Int,

  height:Int,

  configuration: PageRenderConfiguration): Bitmap
```

```
public Bitmap renderPageToBitmap(

  @NonNull final Context context,

  final int pageIndex,

  final int width,

  final int height,

  @NonNull final PageRenderConfiguration configuration)
```

## [Copy link to this section](https://www.nutrient.io/blog/rendering-pdfs-on-android/\#the-android-side-of-pdf-rendering) The Android side of PDF rendering

Now the main challenge we need to solve is optimizing the use of this simple API above in order to get the user experience we want. On the Android side we are concerned with reusing bitmaps, rendering images in optimal sizes, avoiding rendering the parts we already had, prioritizing which pages to render first, etc.

## [Copy link to this section](https://www.nutrient.io/blog/rendering-pdfs-on-android/\#full-pages) Full pages

The first things we need to render when opening the document are the pages users will browse. First we render a couple of pages (three to five, depending on the device) around the visible page in lower resolution. If we were to render higher-resolution images from the get-go, this would increase the waiting time, and we don‘t want our users to have to wait unnecessarily. Low-resolution images are relatively cheap when it comes to rendering times, yet they‘re sharp enough for the initial page image that‘ll be displayed before the high-res image comes in.

\| \| \| \| \| \|

\|

Your browser doesn't support HTML5 video. Here is a [link to the video](https://www.nutrient.io/_astro/media/images/blog/2018/rendering-pdfs-on-android/opening-screen.mp4) instead.

\|

Your browser doesn't support HTML5 video. Here is a [link to the video](https://www.nutrient.io/_astro/media/images/blog/2018/rendering-pdfs-on-android/grid-view.mp4) instead.

\|

You may have noticed that we have page thumbnails — used for navigating the document — below the main document view. In addition to the thumbnails, we also provide a page grid view, using preview images that are close in size to the thumbnails mentioned. We can take advantage of this fact by reusing the same images for both, thereby creating a cache of rendered pages we can reuse. This way, we end up having three separate resolutions (low-res, thumbnails/grid, high-res) instead of four (low-res, thumbnails, grid, high-res).

The next thing that comes into play is the high-res image for the viewer. The page a user is currently reading should be clear and sharp, which is why we need a high-res image. But we only render them for the pages that are visible; otherwise, rendering is too expensive. Not only that, but users don‘t see the difference between high-res and low-res images when scrolling through the document. So as soon as the scrolling starts, the high-res image gets removed and the bitmap gets recycled.

## [Copy link to this section](https://www.nutrient.io/blog/rendering-pdfs-on-android/\#rendering-page-regions) Rendering page regions

Page regions are parts of the page we need to render in high resolution. Together they form the image that‘s visible when a user zooms in on the page. It is the hardest part of implementation since, if it‘s not managed properly, it can generate a lot of memory problems (heap overflow) and slow rendering times.

So when the page gets zoomed in, we need a part of the page to be re-rendered and placed in the correct location on top of the low-resolution and high-resolution full-page images. The naive approach would be to just simply request the visible rectangle on the screen to be rendered. Let‘s see why that is a bad approach:

- The user zooms in and then waits some time without any indication that the image is being rendered.
- Once the user begins scrolling on the page, the non-rendered regions show, and they look pretty bad.
- We have to rerender a region once the scrolling stops, meaning the non-rendered regions are blurry during the entire scrolling process.
- The new image we need could also overlap with an old image we had, meaning we could be rendering the same image all over again, just in a different place.
- And so on…

## [Copy link to this section](https://www.nutrient.io/blog/rendering-pdfs-on-android/\#using-tiled-rendering) Using tiled rendering

To avoid most of the aforementioned problems, we decided to implement a “tiled” or “grid” rendering. This means splitting the screen in tiles and just rendering the parts of the pages covered by those tiles. This works by splitting the screen in a pre-defined number of tiles. We decided to go with 12 (4×3), because having more tiles means more rendering calls when moving around (which equates to more C++ calls). You can play with that number and try to optimize it for your own implementation.

Now while scrolling around, append new tiles to the tiles that are already rendered. At the same time, remove those that are no longer visible. By using the previously mentioned bitmap pools, this approach will provide you with a fixed pool of tiles and will not allocate and deallocate memory unnecessarily.

![Tile rendering](https://www.nutrient.io/_astro/tiles-movement.8dkef6bc_Z1aTvVN.webp)

This way we can asynchronously request rendering as soon as a tile becomes visible, despite the scrolling action running on the main thread. We can do this because the size we need and the region we need to render are determined. If we were to render the region as a whole, as soon as the rendering is requested, the region that needs to be shown would already be invalidated due to the scrolling. With tiles, you still need the same image, but you just reposition the tile.

Another thing we need to keep in mind is the zoom level of the PDF document. This and the current scroll position are the variables needed to calculate which parts of the page need to be rendered. Now, since we define tiles based on the screen size and not the relative page size, we still get to use tile bitmaps from the old zoom scale, but we just need to recalculate the new region.

Quick showcase (green tiles are the ones being scheduled for rendering):

<video src=“/assets/images/blog/2018/rendering-pdfs-on-android/tile-rendering.mp4” width=“50%” playsinline loop muted autoplay>

#### Explore related topics

[Android](https://www.nutrient.io/blog/tags/android/) [Performance](https://www.nutrient.io/blog/tags/performance/) [UI/UX](https://www.nutrient.io/blog/tags/ui-ux/) [Development](https://www.nutrient.io/blog/tags/development/)

[Try for free Ready to get started?](https://www.nutrient.io/try/)

## Related SDK articles

[Explore more](https://www.nutrient.io/blog/categories/sdk/)

[![Introducing Jetpack Compose support](https://www.nutrient.io/_astro/article-header.4sjyFnRX_Z19aYvE.webp)](https://www.nutrient.io/blog/introducing-jetpack-compose-support/)

![Gabriel Bunselmeyer](https://www.nutrient.io/_astro/default-avatar.DzCEIadE_ZznCP0.webp)

Gabriel Bunselmeyer

## [Introducing Jetpack Compose support](https://www.nutrient.io/blog/introducing-jetpack-compose-support/)

[![Why Should You Care about Manual Testing?](https://www.nutrient.io/_astro/article-header.C_M9wyHw_ZpimC5.webp)](https://www.nutrient.io/blog/pragmatic-manual-testing/)

![Tomáš Šurín](https://www.nutrient.io/_astro/tomas-surin.Cu-29wt3_Z1Lb2o.webp)

Tomáš Šurín

## [Why Should You Care about Manual Testing?](https://www.nutrient.io/blog/pragmatic-manual-testing/)

[![Change Android themes with circular animations](https://www.nutrient.io/_astro/article-header.QnZTr1pE_adTtL.webp)](https://www.nutrient.io/blog/change-android-themes-with-circular-reveal-animation/)

![Simone Arpe](https://www.nutrient.io/_astro/default-avatar.DzCEIadE_ZznCP0.webp)

Simone Arpe

## [Change Android themes with circular animations](https://www.nutrient.io/blog/change-android-themes-with-circular-reveal-animation/)

Ask AI