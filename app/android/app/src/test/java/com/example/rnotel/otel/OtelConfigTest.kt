package com.example.rnotel.otel

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OtelConfigTest {
  @Test
  fun `parses BuildConfig strings the same way as the JS side`() {
    val config = OtelConfig.from(
      endpoint = " https://otlp.example.com/ ",
      headers = "Authorization=Bearer%20abc,Dash0-Dataset=my-dataset",
      serviceName = "rn-otel-example-app",
      resourceAttributes = "deployment.environment.name=production,dash0.resource.type=browser",
    )
    assertTrue(config.enabled)
    assertEquals("https://otlp.example.com", config.endpoint)
    assertEquals(mapOf("Authorization" to "Bearer abc", "Dash0-Dataset" to "my-dataset"), config.headers)
    assertEquals("rn-otel-example-app", config.serviceName)
    assertEquals(
      mapOf("deployment.environment.name" to "production", "dash0.resource.type" to "browser"),
      config.resourceAttributes,
    )
  }

  @Test
  fun `an empty endpoint turns the agent off`() {
    assertFalse(OtelConfig.from("", "", "", "").enabled)
  }

  @Test
  fun `a blank service name falls back to the default`() {
    assertEquals(OtelConfig.DEFAULT_SERVICE_NAME, OtelConfig.from("https://x", "", " ", "").serviceName)
  }

  @Test
  fun `malformed list entries are skipped`() {
    assertEquals(mapOf("a" to "1"), OtelConfig.parseKeyValueList("a=1,=2,novalue,"))
  }
}
