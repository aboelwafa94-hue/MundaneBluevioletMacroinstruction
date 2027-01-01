package com.abuelwafa.studio

import org.json.JSONObject

internal object NativePdfSourcePageReferences {
  const val MAX_JSON_CHARS = 64 * 1024
  const val MAX_REFERENCES = 2_000

  /** Returns validated 0-based board-page -> 0-based source-page indices. */
  fun parse(
    serialized: String,
    boardPageCount: Int,
    sourcePageCount: Int,
  ): Map<Int, Int> {
    if (serialized.length !in 2..MAX_JSON_CHARS || boardPageCount <= 0 || sourcePageCount <= 0) {
      return emptyMap()
    }
    val json = runCatching { JSONObject(serialized) }.getOrNull() ?: return emptyMap()
    if (json.length() > MAX_REFERENCES) return emptyMap()

    return buildMap {
      val keys = json.keys()
      while (keys.hasNext()) {
        val boardPage = keys.next().toIntOrNull() ?: continue
        val sourcePage = json.optInt(boardPage.toString(), -1)
        if (boardPage !in 1..boardPageCount || sourcePage !in 1..sourcePageCount) continue
        put(boardPage - 1, sourcePage - 1)
      }
    }
  }
}
