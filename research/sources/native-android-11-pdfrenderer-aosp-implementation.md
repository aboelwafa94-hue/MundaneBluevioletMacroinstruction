Source: https://android.googlesource.com/platform/frameworks/base/+/260a36d/core/jni/android/graphics/pdf/PdfRenderer.cpp
Title: core/jni/android/graphics/pdf/PdfRenderer.cpp - platform/frameworks/base - Git at Google
Fetched: 2026-12-08T16:01:37.449Z

[android](https://android.googlesource.com/?format=HTML)/ [platform](https://android.googlesource.com/platform/)/ [frameworks](https://android.googlesource.com/platform/frameworks/)/ [base](https://android.googlesource.com/platform/frameworks/base/)/ [260a36d](https://android.googlesource.com/platform/frameworks/base/+/260a36d)/ [.](https://android.googlesource.com/platform/frameworks/base/+/260a36d/)/ [core](https://android.googlesource.com/platform/frameworks/base/+/260a36d/core)/ [jni](https://android.googlesource.com/platform/frameworks/base/+/260a36d/core/jni)/ [android](https://android.googlesource.com/platform/frameworks/base/+/260a36d/core/jni/android)/ [graphics](https://android.googlesource.com/platform/frameworks/base/+/260a36d/core/jni/android/graphics)/ [pdf](https://android.googlesource.com/platform/frameworks/base/+/260a36d/core/jni/android/graphics/pdf)/PdfRenderer.cpp

blob: 006eef847a12dbc456e946cda7eea16c44aecf01 \[ [file](https://android.googlesource.com/platform/frameworks/base/+/260a36d/core/jni/android/graphics/pdf/PdfRenderer.cpp)\]

|     |     |
| --- | --- |
|  | /\* |
|  | \\* Copyright (C) 2014 The Android Open Source Project |
|  | \* |
|  | \\* Licensed under the Apache License, Version 2.0 (the "License"); |
|  | \\* you may not use this file except in compliance with the License. |
|  | \\* You may obtain a copy of the License at |
|  | \* |
|  | \\* http://www.apache.org/licenses/LICENSE-2.0 |
|  | \* |
|  | \\* Unless required by applicable law or agreed to in writing, software |
|  | \\* distributed under the License is distributed on an "AS IS" BASIS, |
|  | \\* WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. |
|  | \\* See the License for the specific language governing permissions and |
|  | \\* limitations under the License. |
|  | \*/ |
|  |  |
|  | #include"jni.h" |
|  | #include"JNIHelp.h" |
|  | #include"GraphicsJNI.h" |
|  | #include"SkBitmap.h" |
|  | #include"SkMatrix.h" |
|  | #include"fpdfview.h" |
|  |  |
|  | #pragma GCC diagnostic push |
|  | #pragma GCC diagnostic ignored "-Wdelete-non-virtual-dtor" |
|  | #include"fsdk\_rendercontext.h" |
|  | #pragma GCC diagnostic pop |
|  |  |
|  | #include"core\_jni\_helpers.h" |
|  | #include<vector> |
|  | #include<utils/Log.h> |
|  | #include<unistd.h> |
|  | #include<sys/types.h> |
|  | #include<unistd.h> |
|  |  |
|  | namespace android { |
|  |  |
|  | staticconstint RENDER\_MODE\_FOR\_DISPLAY =1; |
|  | staticconstint RENDER\_MODE\_FOR\_PRINT =2; |
|  |  |
|  | staticstruct{ |
|  | jfieldID x; |
|  | jfieldID y; |
|  | } gPointClassInfo; |
|  |  |
|  | staticMutex sLock; |
|  |  |
|  | staticint sUnmatchedInitRequestCount =0; |
|  |  |
|  | staticvoid initializeLibraryIfNeeded(){ |
|  | Mutex::Autolock \_l(sLock); |
|  | if(sUnmatchedInitRequestCount ==0){ |
|  | FPDF\_InitLibrary(); |
|  | } |
|  | sUnmatchedInitRequestCount++; |
|  | } |
|  |  |
|  | staticvoid destroyLibraryIfNeeded(){ |
|  | Mutex::Autolock \_l(sLock); |
|  | sUnmatchedInitRequestCount--; |
|  | if(sUnmatchedInitRequestCount ==0){ |
|  | FPDF\_DestroyLibrary(); |
|  | } |
|  | } |
|  |  |
|  | staticint getBlock(void\* param,unsignedlong position,unsignedchar\* outBuffer, |
|  | unsignedlong size){ |
|  | constint fd =reinterpret\_cast<intptr\_t>(param); |
|  | constint readCount = pread(fd, outBuffer, size, position); |
|  | if(readCount <0){ |
|  | ALOGE("Cannot read from file descriptor. Error:%d", errno); |
|  | return0; |
|  | } |
|  | return1; |
|  | } |
|  |  |
|  | static jlong nativeCreate(JNIEnv\* env, jclass thiz, jint fd, jlong size){ |
|  | initializeLibraryIfNeeded(); |
|  |  |
|  | FPDF\_FILEACCESS loader; |
|  | loader.m\_FileLen = size; |
|  | loader.m\_Param =reinterpret\_cast<void\*>(intptr\_t(fd)); |
|  | loader.m\_GetBlock =&getBlock; |
|  |  |
|  | FPDF\_DOCUMENT document = FPDF\_LoadCustomDocument(&loader, NULL); |
|  |  |
|  | if(!document){ |
|  | constlong error = FPDF\_GetLastError(); |
|  | switch(error){ |
|  | case FPDF\_ERR\_PASSWORD: |
|  | case FPDF\_ERR\_SECURITY:{ |
|  | jniThrowExceptionFmt(env,"java/lang/SecurityException", |
|  | "cannot create document. Error: %ld", error); |
|  | }break; |
|  | default:{ |
|  | jniThrowExceptionFmt(env,"java/io/IOException", |
|  | "cannot create document. Error: %ld", error); |
|  | }break; |
|  | } |
|  | destroyLibraryIfNeeded(); |
|  | return-1; |
|  | } |
|  |  |
|  | returnreinterpret\_cast<jlong>(document); |
|  | } |
|  |  |
|  | static jlong nativeOpenPageAndGetSize(JNIEnv\* env, jclass thiz, jlong documentPtr, |
|  | jint pageIndex, jobject outSize){ |
|  | FPDF\_DOCUMENT document =reinterpret\_cast<FPDF\_DOCUMENT>(documentPtr); |
|  |  |
|  | FPDF\_PAGE page = FPDF\_LoadPage(document, pageIndex); |
|  |  |
|  | if(!page){ |
|  | jniThrowException(env,"java/lang/IllegalStateException", |
|  | "cannot load page"); |
|  | return-1; |
|  | } |
|  |  |
|  | double width =0; |
|  | double height =0; |
|  |  |
|  | constint result = FPDF\_GetPageSizeByIndex(document, pageIndex,&width,&height); |
|  |  |
|  | if(!result){ |
|  | jniThrowException(env,"java/lang/IllegalStateException", |
|  | "cannot get page size"); |
|  | return-1; |
|  | } |
|  |  |
|  | env->SetIntField(outSize, gPointClassInfo.x, width); |
|  | env->SetIntField(outSize, gPointClassInfo.y, height); |
|  |  |
|  | returnreinterpret\_cast<jlong>(page); |
|  | } |
|  |  |
|  | staticvoid nativeClosePage(JNIEnv\* env, jclass thiz, jlong pagePtr){ |
|  | FPDF\_PAGE page =reinterpret\_cast<FPDF\_PAGE>(pagePtr); |
|  | FPDF\_ClosePage(page); |
|  | } |
|  |  |
|  | staticvoid nativeClose(JNIEnv\* env, jclass thiz, jlong documentPtr){ |
|  | FPDF\_DOCUMENT document =reinterpret\_cast<FPDF\_DOCUMENT>(documentPtr); |
|  | FPDF\_CloseDocument(document); |
|  | destroyLibraryIfNeeded(); |
|  | } |
|  |  |
|  | static jint nativeGetPageCount(JNIEnv\* env, jclass thiz, jlong documentPtr){ |
|  | FPDF\_DOCUMENT document =reinterpret\_cast<FPDF\_DOCUMENT>(documentPtr); |
|  | return FPDF\_GetPageCount(document); |
|  | } |
|  |  |
|  | static jboolean nativeScaleForPrinting(JNIEnv\* env, jclass thiz, jlong documentPtr){ |
|  | FPDF\_DOCUMENT document =reinterpret\_cast<FPDF\_DOCUMENT>(documentPtr); |
|  | return FPDF\_VIEWERREF\_GetPrintScaling(document); |
|  | } |
|  |  |
|  | staticvoidDropContext(void\* data){ |
|  | delete(CRenderContext\*) data; |
|  | } |
|  |  |
|  | staticvoid renderPageBitmap(FPDF\_BITMAP bitmap, FPDF\_PAGE page,int destLeft,int destTop, |
|  | int destRight,int destBottom,SkMatrix\* transform,int flags){ |
|  | // Note: this code ignores the currently unused RENDER\_NO\_NATIVETEXT, |
|  | // FPDF\_RENDER\_LIMITEDIMAGECACHE, FPDF\_RENDER\_FORCEHALFTONE, FPDF\_GRAYSCALE, |
|  | // and FPDF\_ANNOT flags. To add support for that refer to FPDF\_RenderPage\_Retail |
|  | // in fpdfview.cpp |
|  |  |
|  | CRenderContext\* pContext =newCRenderContext; |
|  |  |
|  | CPDF\_Page\* pPage =(CPDF\_Page\*) page; |
|  | pPage->SetPrivateData((void\*)1, pContext,DropContext); |
|  |  |
|  | CFX\_FxgeDevice\* fxgeDevice =new CFX\_FxgeDevice; |
|  | pContext->m\_pDevice = fxgeDevice; |
|  |  |
|  | // Reverse the bytes (last argument TRUE) since the Android |
|  | // format is ARGB while the renderer uses BGRA internally. |
|  | fxgeDevice->Attach((CFX\_DIBitmap\*) bitmap,0, TRUE); |
|  |  |
|  | CPDF\_RenderOptions\* renderOptions = pContext->m\_pOptions; |
|  |  |
|  | if(!renderOptions){ |
|  | renderOptions =new CPDF\_RenderOptions; |
|  | pContext->m\_pOptions = renderOptions; |
|  | } |
|  |  |
|  | if(flags & FPDF\_LCD\_TEXT){ |
|  | renderOptions->m\_Flags \|= RENDER\_CLEARTYPE; |
|  | }else{ |
|  | renderOptions->m\_Flags &=~RENDER\_CLEARTYPE; |
|  | } |
|  |  |
|  | const CPDF\_OCContext::UsageType usage =(flags & FPDF\_PRINTING) |
|  | ? CPDF\_OCContext::Print: CPDF\_OCContext::View; |
|  |  |
|  | renderOptions->m\_AddFlags = flags >>8; |
|  | renderOptions->m\_pOCContext =new CPDF\_OCContext(pPage->m\_pDocument, usage); |
|  |  |
|  | fxgeDevice->SaveState(); |
|  |  |
|  | FX\_RECT clip; |
|  | clip.left = destLeft; |
|  | clip.right = destRight; |
|  | clip.top = destTop; |
|  | clip.bottom = destBottom; |
|  | fxgeDevice->SetClip\_Rect(&clip); |
|  |  |
|  | CPDF\_RenderContext\* pageContext =new CPDF\_RenderContext; |
|  | pContext->m\_pContext = pageContext; |
|  | pageContext->Create(pPage); |
|  |  |
|  | CFX\_AffineMatrix matrix; |
|  | if(!transform){ |
|  | pPage->GetDisplayMatrix(matrix, destLeft, destTop, destRight - destLeft, |
|  | destBottom - destTop,0); |
|  | }else{ |
|  | // PDF's coordinate system origin is left-bottom while |
|  | // in graphics it is the top-left, so remap the origin. |
|  | matrix.Set(1,0,0,-1,0, pPage->GetPageHeight()); |
|  |  |
|  | SkScalar transformValues\[6\]; |
|  | if(transform->asAffine(transformValues)){ |
|  | matrix.Concat(transformValues\[SkMatrix::kAScaleX\], transformValues\[SkMatrix::kASkewY\], |
|  | transformValues\[SkMatrix::kASkewX\], transformValues\[SkMatrix::kAScaleY\], |
|  | transformValues\[SkMatrix::kATransX\], transformValues\[SkMatrix::kATransY\]); |
|  | }else{ |
|  | // Already checked for a return value of false in the caller, so this should never |
|  | // happen. |
|  | ALOGE("Error rendering page!"); |
|  | } |
|  |  |
|  | } |
|  | pageContext->AppendObjectList(pPage,&matrix); |
|  |  |
|  | pContext->m\_pRenderer =new CPDF\_ProgressiveRenderer; |
|  | pContext->m\_pRenderer->Start(pageContext, fxgeDevice, renderOptions, NULL); |
|  |  |
|  | fxgeDevice->RestoreState(); |
|  |  |
|  | pPage->RemovePrivateData((void\*)1); |
|  |  |
|  | delete pContext; |
|  | } |
|  |  |
|  | staticvoid nativeRenderPage(JNIEnv\* env, jclass thiz, jlong documentPtr, jlong pagePtr, |
|  | jobject jbitmap, jint destLeft, jint destTop, jint destRight, jint destBottom, |
|  | jlong matrixPtr, jint renderMode){ |
|  |  |
|  | FPDF\_PAGE page =reinterpret\_cast<FPDF\_PAGE>(pagePtr); |
|  | SkMatrix\* skMatrix =reinterpret\_cast<SkMatrix\*>(matrixPtr); |
|  |  |
|  | SkBitmap skBitmap; |
|  | GraphicsJNI::getSkBitmap(env, jbitmap,&skBitmap); |
|  |  |
|  | SkAutoLockPixels alp(skBitmap); |
|  |  |
|  | constint stride = skBitmap.width()\*4; |
|  |  |
|  | FPDF\_BITMAP bitmap =FPDFBitmap\_CreateEx(skBitmap.width(), skBitmap.height(), |
|  | FPDFBitmap\_BGRA, skBitmap.getPixels(), stride); |
|  |  |
|  | if(!bitmap){ |
|  | ALOGE("Erorr creating bitmap"); |
|  | return; |
|  | } |
|  |  |
|  | int renderFlags =0; |
|  | if(renderMode == RENDER\_MODE\_FOR\_DISPLAY){ |
|  | renderFlags \|= FPDF\_LCD\_TEXT; |
|  | }elseif(renderMode == RENDER\_MODE\_FOR\_PRINT){ |
|  | renderFlags \|= FPDF\_PRINTING; |
|  | } |
|  |  |
|  | if(skMatrix &&!skMatrix->asAffine(NULL)){ |
|  | jniThrowException(env,"java/lang/IllegalArgumentException", |
|  | "transform matrix has perspective. Only affine matrices are allowed."); |
|  | return; |
|  | } |
|  |  |
|  | renderPageBitmap(bitmap, page, destLeft, destTop, destRight, |
|  | destBottom, skMatrix, renderFlags); |
|  |  |
|  | skBitmap.notifyPixelsChanged(); |
|  | } |
|  |  |
|  | staticJNINativeMethod gPdfRenderer\_Methods\[\]={ |
|  | {"nativeCreate","(IJ)J",(void\*) nativeCreate}, |
|  | {"nativeClose","(J)V",(void\*) nativeClose}, |
|  | {"nativeGetPageCount","(J)I",(void\*) nativeGetPageCount}, |
|  | {"nativeScaleForPrinting","(J)Z",(void\*) nativeScaleForPrinting}, |
|  | {"nativeRenderPage","(JJLandroid/graphics/Bitmap;IIIIJI)V",(void\*) nativeRenderPage}, |
|  | {"nativeOpenPageAndGetSize","(JILandroid/graphics/Point;)J",(void\*) nativeOpenPageAndGetSize}, |
|  | {"nativeClosePage","(J)V",(void\*) nativeClosePage} |
|  | }; |
|  |  |
|  | int register\_android\_graphics\_pdf\_PdfRenderer(JNIEnv\* env){ |
|  | int result =RegisterMethodsOrDie( |
|  | env,"android/graphics/pdf/PdfRenderer", gPdfRenderer\_Methods, |
|  | NELEM(gPdfRenderer\_Methods)); |
|  |  |
|  | jclass clazz =FindClassOrDie(env,"android/graphics/Point"); |
|  | gPointClassInfo.x =GetFieldIDOrDie(env, clazz,"x","I"); |
|  | gPointClassInfo.y =GetFieldIDOrDie(env, clazz,"y","I"); |
|  |  |
|  | return result; |
|  | }; |
|  |  |
|  | }; |