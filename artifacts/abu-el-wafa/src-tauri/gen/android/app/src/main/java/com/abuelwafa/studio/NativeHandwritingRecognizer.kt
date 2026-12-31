package com.abuelwafa.studio

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.googlecode.tesseract.android.TessBaseAPI
import java.io.File

internal data class NativeHandwritingRecognitionResult(
  val text: String,
  val confidence: Int?,
)

internal class NativeHandwritingRecognizer(private val filesDirectory: File) {
  fun recognizeJpeg(imageBytes: ByteArray): NativeHandwritingRecognitionResult {
    require(imageBytes.isNotEmpty() && imageBytes.size <= MAX_IMAGE_BYTES) {
      "The handwriting preview image is invalid or too large."
    }
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.size, bounds)
    check(bounds.outWidth in 1..MAX_IMAGE_EDGE && bounds.outHeight in 1..MAX_IMAGE_EDGE) {
      "The handwriting preview image has unsupported dimensions."
    }
    val bitmap = BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.size)
      ?: throw IllegalArgumentException("Could not read the selected handwriting image.")
    check(bitmap.width > 0 && bitmap.height > 0 && bitmap.width <= MAX_IMAGE_EDGE && bitmap.height <= MAX_IMAGE_EDGE) {
      "The handwriting preview image has unsupported dimensions."
    }

    val store = NativeHandwritingModelStore(filesDirectory)
    check(store.isInstalled("ara") && store.isInstalled("eng")) {
      "Arabic and English handwriting models are not installed locally."
    }

    val recognizer = TessBaseAPI()
    try {
      check(recognizer.init(File(filesDirectory, "native-handwriting").absolutePath, "ara+eng", TessBaseAPI.OEM_LSTM_ONLY)) {
        "Could not initialize the local handwriting recognizer."
      }
      recognizer.setPageSegMode(TessBaseAPI.PageSegMode.PSM_AUTO)
      recognizer.setVariable("preserve_interword_spaces", "1")
      recognizer.setVariable("user_defined_dpi", "300")
      recognizer.setImage(bitmap)
      val recognized = recognizer.getUTF8Text()?.trim().orEmpty()
      val confidence = recognizer.meanConfidence().takeIf { it in 0..100 }
      return NativeHandwritingRecognitionResult(recognized, confidence)
    } finally {
      recognizer.recycle()
      bitmap.recycle()
    }
  }

  private companion object {
    const val MAX_IMAGE_BYTES = 8 * 1024 * 1024
    const val MAX_IMAGE_EDGE = 2048
  }
}
