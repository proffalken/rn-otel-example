package com.example.rnotel.otel

import com.facebook.react.bridge.ReactApplicationContext
import com.example.rnotel.BuildConfig

/** Turbo Native Module for src/specs/NativeOtelSession.ts (codegen: NativeOtelSessionSpec). */
class OtelSessionModule(reactContext: ReactApplicationContext) : NativeOtelSessionSpec(reactContext) {
  override fun getName() = NAME

  override fun getSessionId(): String? = OtelRum.sessionId()

  override fun getAppVersion(): String = BuildConfig.VERSION_NAME

  override fun getBuildNumber(): String = BuildConfig.VERSION_CODE.toString()

  companion object {
    const val NAME = "NativeOtelSession"
  }
}
