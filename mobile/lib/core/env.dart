import 'dart:io' show Platform;

import 'package:flutter/foundation.dart' show kIsWeb;

/// Runtime configuration for the Sow2Track backend.
///
/// Resolution order for the API base URL:
///  1. `--dart-define=API_BASE_URL=<url>` — always wins (physical devices, CI).
///  2. Android (emulator/device) — `http://10.0.2.2:5000`, the host-machine
///     loopback alias exposed by the Android emulator. A physical Android
///     device must use option 1 with the host's LAN IP.
///  3. Everything else (Flutter Web, Windows/desktop, iOS Simulator) —
///     `http://localhost:5000`, since those share the host's network stack.
abstract final class Env {
  const Env._();

  static const String _override =
      String.fromEnvironment('API_BASE_URL', defaultValue: '');

  static const String _androidHost = 'http://10.0.2.2:5000';
  static const String _localHost = 'http://localhost:5000';

  static String get apiBaseUrl {
    if (_override.isNotEmpty) return _override;
    if (!kIsWeb && Platform.isAndroid) return _androidHost;
    return _localHost;
  }
}
