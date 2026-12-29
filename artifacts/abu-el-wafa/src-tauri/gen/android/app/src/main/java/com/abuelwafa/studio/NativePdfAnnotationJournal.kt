package com.abuelwafa.studio

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

/** Durable handoff for native strokes while the WebView activity is paused. */
internal object NativePdfAnnotationJournal {
  private const val FILE_NAME = "native-pdf-annotation-journal.jsonl"
  private const val MAX_BYTES = 64L * 1024L * 1024L
  private val lock = Any()

  fun append(context: Context, docId: String, pageNumber: Int, annotation: JSONObject) {
    require(docId.isNotBlank()) { "Document ID is missing." }
    require(pageNumber > 0) { "Page number is invalid." }
    require(annotation.optString("id").isNotBlank()) { "Annotation ID is missing." }
    require(annotation.optString("type") == "pen" || annotation.optString("type") == "highlight") {
      "Only pen strokes can be returned from the native reader."
    }
    val line = JSONObject()
      .put("id", annotation.optString("id"))
      .put("docId", docId)
      .put("page", pageNumber)
      .put("object", annotation)
      .toString() + "\n"
    val file = journalFile(context)
    synchronized(lock) {
      require(file.length() + line.toByteArray(Charsets.UTF_8).size <= MAX_BYTES) {
        "Native annotation journal is full."
      }
      FileOutputStream(file, true).use { output ->
        output.write(line.toByteArray(Charsets.UTF_8))
        output.fd.sync()
      }
    }
  }

  fun readPendingJson(context: Context): String = synchronized(lock) {
    val file = journalFile(context)
    if (!file.isFile || file.length() == 0L) return@synchronized "[]"
    val result = JSONArray()
    file.forEachLine(Charsets.UTF_8) { line ->
      if (line.isNotBlank()) result.put(JSONObject(line))
    }
    result.toString()
  }

  fun acknowledge(context: Context, idsJson: String): Boolean {
    val ids = JSONArray(idsJson)
    val acknowledged = buildSet {
      for (index in 0 until ids.length()) {
        val id = ids.optString(index)
        if (id.isNotBlank()) add(id)
      }
    }
    if (acknowledged.isEmpty()) return true

    synchronized(lock) {
      val file = journalFile(context)
      if (!file.isFile) return true
      val retained = file.useLines(Charsets.UTF_8) { lines ->
        lines.filter { line ->
          if (line.isBlank()) return@filter false
          JSONObject(line).optString("id") !in acknowledged
        }.toList()
      }
      val temporary = File(file.parentFile, "$FILE_NAME.tmp")
      FileOutputStream(temporary, false).use { output ->
        retained.forEach { line ->
          output.write(line.toByteArray(Charsets.UTF_8))
          output.write('\n'.code)
        }
        output.fd.sync()
      }
      if (!temporary.renameTo(file)) {
        temporary.delete()
        return false
      }
      return true
    }
  }

  private fun journalFile(context: Context): File = File(context.filesDir, FILE_NAME)
}
