import 'package:flutter/foundation.dart';

/// "View all sows" from a heat check task (caretaker): Home opens Awaiting
/// Check with this sow's card outlined. Home listens and clears it.
class HomeFocusRequest {
  HomeFocusRequest(this.sowId);

  final String sowId;
}

/// The caretaker's Home is the first screen of their app (no routes to pass
/// it along), so a request goes through here.
final ValueNotifier<HomeFocusRequest?> caretakerHomeFocus = ValueNotifier(null);
