package com.example.rnotel.otel

import java.net.URLDecoder

/**
 * Telemetry settings for the native agent. MainApplication passes in the
 * BuildConfig fields that react-native-config generates from `.env`, so the
 * agent and the JS SDK read the same values without a manifest or plugin.
 */
data class OtelConfig(
  val endpoint: String,
  val headers: Map<String, String>,
  val serviceName: String,
  val resourceAttributes: Map<String, String>,
) {
  val enabled: Boolean get() = endpoint.isNotBlank()

  companion object {
    const val DEFAULT_SERVICE_NAME = "rn-otel-example-app"

    fun from(endpoint: String, headers: String, serviceName: String, resourceAttributes: String) = OtelConfig(
      endpoint = endpoint.trim().trimEnd('/'),
      headers = parseKeyValueList(headers),
      serviceName = serviceName.trim().ifEmpty { DEFAULT_SERVICE_NAME },
      resourceAttributes = parseKeyValueList(resourceAttributes),
    )

    /** The OTel spec's `k1=v1,k2=v2` list format, values URL-decoded. */
    fun parseKeyValueList(input: String?): Map<String, String> {
      if (input.isNullOrBlank()) return emptyMap()
      return input.split(',').mapNotNull { entry ->
        val idx = entry.indexOf('=')
        if (idx <= 0) return@mapNotNull null
        val key = entry.substring(0, idx).trim()
        val raw = entry.substring(idx + 1).trim()
        if (key.isEmpty()) null
        else key to runCatching { URLDecoder.decode(raw, "UTF-8") }.getOrDefault(raw)
      }.toMap()
    }
  }
}
