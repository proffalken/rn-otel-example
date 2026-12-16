# Gotchas

Problems met while building this example, and their fixes.

| Symptom | Cause | Fix |
| --- | --- | --- |
| Spans never export, and there's no error | In SDK 3.x, processors take an options object. Passing the exporter directly sets it to `undefined`. | `new BatchSpanProcessor({ exporter })`, and run `tsc`, which catches it |
| Imports fail after upgrading | `sdk-trace-base` and `sdk-trace-web` are deprecated in 3.x | Use `@opentelemetry/sdk-trace` (`TracerProvider`) |
| Child spans lose their parent after `await` | No async context in React Native | Pass `Context` explicitly ([step 5](android.md#5-pass-context-explicitly)) |
| Exporter requests show up as traced HTTP calls | The global `fetch` was instrumented | Wrap `fetch` for API calls only |
| Tests pass, but the phone behaves differently | Jest loads OpenTelemetry's Node build; Metro ships the browser build | `jest/resolver.js` makes Jest resolve the browser build too |
| Jest fails with `Unexpected token 'export'` in `react-native-config` | The library ships untranspiled ES modules and needs a native module Jest doesn't have | Mock it in `jest/setup.js` with an empty config, which also tests the telemetry-off path |
| Kotlin compile fails: `Unresolved reference 'OTEL_...'` | The key is missing from `.env`, so `react-native-config` generated no `BuildConfig` field | Keep every key in `.env`, even if empty. In CI, copy `.env.example` to `.env` |
| `os.name` is a long build fingerprint on some phones | Vendors report the OS name differently | Set `os.name=Android` in code |
| The release app can't reach `http://` addresses | Release builds block cleartext HTTP | Use HTTPS, or `ALLOW_CLEARTEXT_HTTP=true` for local testing only |
| The native exporter logs `UnknownHostException` after the app goes to the background | The OS cut network access for the backgrounded app (seen on Xiaomi HyperOS) | Keep the agent's disk buffering on: the data is sent when the app returns to the foreground |
| The backend returns HTTP 200 but no data appears | The token's dataset or signal types don't match what was sent | Check the token's settings, and look for a known trace ID. A 200 does not prove the data was stored |
| The Gradle build is killed partway through | Building every CPU architecture in parallel runs out of memory | `-PreactNativeArchitectures=arm64-v8a --max-workers=1` |
