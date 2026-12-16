package com.example.rnotel

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.example.rnotel.otel.OtelConfig
import com.example.rnotel.otel.OtelRum
import com.example.rnotel.otel.OtelSessionPackage

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // The app's own Turbo Native Module: hands JS the agent's session ID.
          add(OtelSessionPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // Start the OpenTelemetry agent before React Native, so app start and
    // early crashes are recorded. The OTEL_* fields come from .env through
    // react-native-config; every one must be in .env or this won't compile.
    OtelRum.start(
      application = this,
      config = OtelConfig.from(
        endpoint = BuildConfig.OTEL_EXPORTER_OTLP_ENDPOINT,
        headers = BuildConfig.OTEL_EXPORTER_OTLP_HEADERS,
        serviceName = BuildConfig.OTEL_SERVICE_NAME,
        resourceAttributes = BuildConfig.OTEL_RESOURCE_ATTRIBUTES,
      ),
      serviceVersion = BuildConfig.VERSION_NAME,
    )
    loadReactNative(this)
  }
}
