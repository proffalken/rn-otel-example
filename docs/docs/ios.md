# iOS (not tested)

The example app targets Android only. These are the equivalent steps for iOS;
they have not been built or run.

- **JavaScript layer:** unchanged. Set `os.name=iOS` and take `os.version` from
  `Platform.constants.osVersion`.
- **Native layer:** add
  [opentelemetry-swift](https://github.com/open-telemetry/opentelemetry-swift)
  (2.6.0 on 16 December 2026) with Swift Package Manager. Start its SDK with
  OTLP/HTTP exporters in `AppDelegate`'s
  `application(_:didFinishLaunchingWithOptions:)`, before React Native starts.
- **Config:** `react-native-config` can expose the same `.env` values to
  `Info.plist`.
- **Session:** check whether your `opentelemetry-swift` release provides a
  session ID. If it doesn't, create one natively and return it from the same
  Turbo Native Module as on Android.
