package com.abuelwafa.studio

import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import org.json.JSONObject

/** Local annotation storage for PDFs opened directly from another Android app. */
internal object NativePdfExternalSessionStore {
  private val lock = Any()
  private const val MAX_JOURNAL_BYTES = 64L * 1024L * 1024L

  fun sessionId(contentUri: String, pdfSha256: String): String {
    require(contentUri.isNotBlank()) { "Shared PDF URI is missing." }
    require(pdfSha256.matches(Regex("^[a-fA-F0-9]{64}$"))) { "PDF checksum is invalid." }
    return sha256("$contentUri\n${pdfSha256.lowercase()}")
  }

  fun appendOperation(
    journalFile: File,
    pageNumber: Int,
    operationId: String,
    operation: String,
    objectId: String,
    annotation: JSONObject?,
  ) {
    require(pageNumber > 0) { "Page number is invalid." }
    require(operationId.isNotBlank()) { "Operation ID is missing." }
    require(objectId.isNotBlank()) { "Annotation ID is missing." }
    require(operation == "upsert" || operation == "delete") { "Annotation operation is invalid." }
    if (operation == "upsert") {
      require(annotation != null && annotation.optString("id") == objectId) {
        "Updated annotation does not match its ID."
      }
    }

    val row = JSONObject()
      .put("id", operationId)
      .put("page", pageNumber)
      .put("operation", operation)
      .put("objectId", objectId)
    if (annotation != null) row.put("object", JSONObject(annotation.toString()))
    val bytes = (row.toString() + "\n").toByteArray(Charsets.UTF_8)

    synchronized(lock) {
      journalFile.parentFile?.mkdirs()
      require(journalFile.length() + bytes.size <= MAX_JOURNAL_BYTES) {
        "Shared PDF annotation journal is full."
      }
      FileOutputStream(journalFile, true).use { output ->
        output.write(bytes)
        output.fd.sync()
      }
    }
  }

  /** Applies pending edits to the reader snapshot and clears the replay log. */
  fun compact(snapshotFile: File, journalFile: File) {
    synchronized(lock) {
      val pages = readSnapshot(snapshotFile)
      if (journalFile.isFile) {
        journalFile.forEachLine(Charsets.UTF_8) { line ->
          if (line.isBlank()) return@forEachLine
          val row = JSONObject(line)
          val pageNumber = row.optInt("page", 0)
          val operation = row.optString("operation")
          val objectId = row.optString("objectId")
          require(pageNumber > 0 && objectId.isNotBlank()) { "Shared PDF edit record is invalid." }
          val page = pages.getOrPut(pageNumber) { linkedMapOf() }
          when (operation) {
            "upsert" -> {
              val annotation = row.optJSONObject("object")
                ?: error("Shared PDF annotation record is missing.")
              require(annotation.optString("id") == objectId) { "Shared PDF annotation ID does not match." }
              page[objectId] = JSONObject(annotation.toString())
            }
            "delete" -> page.remove(objectId)
            else -> error("Shared PDF annotation operation is invalid.")
          }
          if (page.isEmpty()) pages.remove(pageNumber)
        }
      }

      writeSnapshotAtomically(snapshotFile, pages)
      journalFile.parentFile?.mkdirs()
      FileOutputStream(journalFile, false).use { it.fd.sync() }
    }
  }

  private fun readSnapshot(snapshotFile: File): MutableMap<Int, LinkedHashMap<String, JSONObject>> {
    val pages = mutableMapOf<Int, LinkedHashMap<String, JSONObject>>()
    if (!snapshotFile.isFile || snapshotFile.length() == 0L) return pages
    require(snapshotFile.length() <= MAX_JOURNAL_BYTES * 2) { "Shared PDF annotations exceed the size limit." }
    snapshotFile.forEachLine(Charsets.UTF_8) { line ->
      if (line.isBlank()) return@forEachLine
      val row = JSONObject(line)
      val pageNumber = row.optInt("page", 0)
      val objects = row.optJSONArray("objects")
      require(pageNumber > 0 && objects != null) { "Shared PDF annotation snapshot is invalid." }
      val page = pages.getOrPut(pageNumber) { linkedMapOf() }
      for (index in 0 until objects.length()) {
        val annotation = objects.optJSONObject(index)
          ?: error("Shared PDF annotation snapshot contains an invalid object.")
        val objectId = annotation.optString("id")
        require(objectId.isNotBlank()) { "Shared PDF annotation has no ID." }
        page[objectId] = JSONObject(annotation.toString())
      }
    }
    return pages
  }

  private fun writeSnapshotAtomically(
    snapshotFile: File,
    pages: Map<Int, Map<String, JSONObject>>,
  ) {
    snapshotFile.parentFile?.mkdirs()
    val temporary = File(snapshotFile.parentFile, "${snapshotFile.name}.tmp")
    try {
      FileOutputStream(temporary, false).use { output ->
        pages.toSortedMap().forEach { (pageNumber, objects) ->
          if (objects.isEmpty()) return@forEach
          val row = JSONObject().put("page", pageNumber)
          val array = org.json.JSONArray()
          objects.values.forEach { array.put(JSONObject(it.toString())) }
          row.put("objects", array)
          output.write((row.toString() + "\n").toByteArray(Charsets.UTF_8))
        }
        output.fd.sync()
      }
      check(temporary.renameTo(snapshotFile)) { "Could not safely save shared PDF annotations." }
    } finally {
      temporary.delete()
    }
  }

  private fun sha256(value: String): String = MessageDigest.getInstance("SHA-256")
    .digest(value.toByteArray(Charsets.UTF_8))
    .joinToString("") { "%02x".format(it) }
}
