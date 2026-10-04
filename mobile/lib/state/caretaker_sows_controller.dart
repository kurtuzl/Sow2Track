import 'package:flutter/foundation.dart';

import '../models/sow.dart';
import '../services/my_home_api.dart';

/// Single-sow, read-only fetch for the Caretaker Sow Detail screen —
/// `GET /api/sows/farm-visible/:id`, VIEW-gated by farm membership alone
/// (never requires assignment), the only id-based sow fetch available to a
/// Caretaker. A stateless passthrough rather than a cached list: the Detail
/// screen owns its own local loading/error state for the one fetch it needs,
/// same as this app's other one-off detail fetches.
///
/// The farm-wide LIST endpoint this controller used to also expose
/// (`GET /api/sows/farm-visible`, via an "All Sows" screen) was removed —
/// Caretaker Sow Management now shows only the caretaker's own assigned
/// sows via [MyHomeController]/`GET /api/sows/mine`, never a farm-wide
/// browse. The backend's farm-visible list endpoint itself is untouched and
/// still reachable; this controller simply no longer calls it.
class CaretakerSowsController extends ChangeNotifier {
  CaretakerSowsController({required this.api});

  final MyHomeApi api;

  /// Throws on failure (wrong farm, archived, not found); the caller (the
  /// Sow Detail screen) handles that itself.
  Future<Sow> fetchDetail(String id) => api.farmVisibleSowById(id);
}
