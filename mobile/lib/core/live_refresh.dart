import 'package:flutter/foundation.dart';

/// The app's "the farm may have changed" signal (someone else working on the
/// same farm). `app.dart` fires it with its quiet data refresh — every
/// minute, when the app comes back, when the bell brings something new.
/// Screens that fetch their own data (not through a shared controller)
/// listen and re-read quietly. Same idea as Web's `lib/liveRefresh`.
class LiveRefresh {
  LiveRefresh._();

  static final ValueNotifier<int> tick = ValueNotifier(0);

  static void ping() => tick.value++;
}
