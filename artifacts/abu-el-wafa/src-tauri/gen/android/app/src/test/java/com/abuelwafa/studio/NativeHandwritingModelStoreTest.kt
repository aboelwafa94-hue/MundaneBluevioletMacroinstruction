package com.abuelwafa.studio

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.GZIPOutputStream
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class NativeHandwritingModelStoreTest {
  @get:Rule
  val temporaryFolder = TemporaryFolder()

  @Test
  fun installsArabicAndEnglishModelsOnlyInPrivateLocalStorage() {
    val root = temporaryFolder.newFolder("private-files")
    val arabic = ByteArray(256 * 1024) { (it % 251).toByte() }
    val english = ByteArray(192 * 1024) { (it % 239).toByte() }
    val store = NativeHandwritingModelStore(root)

    assertTrue(store.installCompressed("ara", ByteArrayInputStream(gzip(arabic))))
    assertTrue(store.installCompressed("eng", ByteArrayInputStream(gzip(english))))
    assertTrue(store.isInstalled("ara"))
    assertTrue(store.isInstalled("eng"))
    assertArrayEquals(arabic, File(root, "native-handwriting/tessdata/ara.traineddata").readBytes())
    assertArrayEquals(english, File(root, "native-handwriting/tessdata/eng.traineddata").readBytes())
  }

  @Test
  fun rejectsUnsupportedLanguageAndDoesNotMarkCorruptModelInstalled() {
    val root = temporaryFolder.newFolder("private-files")
    val store = NativeHandwritingModelStore(root)

    assertFalse(store.isInstalled("../ara"))
    try {
      store.installCompressed("../ara", ByteArrayInputStream(gzip(ByteArray(256 * 1024))))
      throw AssertionError("Unsupported model language was accepted.")
    } catch (_: IllegalArgumentException) {
      // Expected: only bundled Arabic and English model IDs are accepted.
    }
    try {
      store.installCompressed("ara", ByteArrayInputStream(byteArrayOf(1, 2, 3)))
      throw AssertionError("Corrupt model data was accepted.")
    } catch (_: Exception) {
      // Expected: invalid gzip data must not leave an installed model.
    }
    assertFalse(store.isInstalled("ara"))
  }

  private fun gzip(bytes: ByteArray): ByteArray {
    val output = ByteArrayOutputStream()
    GZIPOutputStream(output).use { it.write(bytes) }
    return output.toByteArray()
  }
}
