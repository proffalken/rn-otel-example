package com.example.rnotel.otel

import android.app.Application
import android.util.Log
import io.opentelemetry.android.OpenTelemetryRum
import io.opentelemetry.android.agent.OpenTelemetryRumInitializer
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds

/**
 * Process-wide holder for the OpenTelemetry Android agent: crashes (including
 * a fatal JS error that ends the process), ANRs, app start, slow and frozen
 * frames. It owns the session; JS reads `session.id` through OtelSessionModule.
 */
object OtelRum {
  private const val TAG = "Otel"

  @Volatile
  var rum: OpenTelemetryRum? = null
    private set

  fun start(application: Application, config: OtelConfig, serviceVersion: String) {
    if (rum != null) return
    if (!config.enabled) {
      Log.i(TAG, "No OTLP endpoint configured; native telemetry disabled")
      return
    }
    // Never let telemetry set-up crash the app.
    rum = runCatching {
      OpenTelemetryRumInitializer.initialize(
        context = application,
        configuration = {
          httpExport {
            baseUrl = config.endpoint
            baseHeaders = config.headers
          }
          resource {
            // service.namespace, deployment.environment.name etc. come from
            // OTEL_RESOURCE_ATTRIBUTES in .env, as on the JS side.
            config.resourceAttributes.forEach { (k, v) -> put(k, v) }
            put("service.name", config.serviceName)
            put("service.version", serviceVersion)
          }
          session {
            backgroundInactivityTimeout = 15.minutes
          }
          // Keep data captured offline or just before a crash.
          diskBuffering {
            enabled(true)
            exportPeriod = 30.seconds
          }
        },
      )
    }.onFailure {
      Log.e(TAG, "OpenTelemetry Android agent failed to start", it)
    }.getOrNull()
  }

  fun sessionId(): String? = rum?.sessionProvider?.getSessionId()?.takeIf { it.isNotEmpty() }
}
