package com.abuelwafa.studio

import java.io.File
import java.io.InputStream
import java.util.zip.GZIPInputStream

internal class NativeHandwritingModelStore(private val filesDirectory: File) {
  private val modelDirectory = File(File(filesDirectory, MODEL_ROOT), "tessdata")

  fun isInstalled(language: String): Boolean =
    isSupportedLanguage(language) && File(modelDirectory, "$language.traineddata").let {
      it.isFile && it.length() in MIN_MODEL_BYTES..MAX_UNCOMPRESSED_MODEL_BYTES
    }

  fun installCompressed(language: String, compressedModel: InputStream): Boolean {
    require(isSupportedLanguage(language)) { "Unsupported handwriting language." }
    check(modelDirectory.isDirectory || modelDirectory.mkdirs()) { "Could not create local handwriting model storage." }

    val destination = File(modelDirectory, "$language.traineddata")
    val temporary = File(modelDirectory, ".$language.traineddata.tmp")
    var written = 0L
    try {
      GZIPInputStream(compressedModel).use { input ->
        temporary.outputStream().buffered().use { output ->
          val buffer = ByteArray(COPY_BUFFER_BYTES)
          while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            written += count
            require(written <= MAX_UNCOMPRESSED_MODEL_BYTES) { "Handwriting model exceeds the supported size." }
            output.write(buffer, 0, count)
          }
        }
      }
      require(written >= MIN_MODEL_BYTES) { "Handwriting model is incomplete." }
      if (destination.exists() && !destination.delete()) {
        throw IllegalStateException("Could not replace the local handwriting model.")
      }
      check(temporary.renameTo(destination)) { "Could not save the local handwriting model." }
      return true
    } catch (error: Exception) {
      temporary.delete()
      throw error
    }
  }

  private fun isSupportedLanguage(language: String): Boolean = language == "ara" || language == "eng"

  private companion object {
    const val MODEL_ROOT = "native-handwriting"
    const val COPY_BUFFER_BYTES = 64 * 1024
    const val MIN_MODEL_BYTES = 128 * 1024L
    const val MAX_UNCOMPRESSED_MODEL_BYTES = 40L * 1024L * 1024L
  }
}
