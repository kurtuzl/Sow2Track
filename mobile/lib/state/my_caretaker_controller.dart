import 'package:flutter/foundation.dart';

import '../core/api_exception.dart';
import '../core/errors.dart';
import '../models/caretaker.dart';
import '../services/my_caretaker_api.dart';

/// Load state of the signed-in Caretaker's own relationship record.
enum MyCaretakerLoadStatus { idle, loading, ready, notFound, error }

/// Owns the signed-in Caretaker's own invitation/membership record
/// (`GET/POST /api/caretakers/me*`). Entirely separate from
/// [CaretakerController], which is the Owner-side management state — a
/// Caretaker account never touches that controller, and an Owner account
/// never touches this one.
class MyCaretakerController extends ChangeNotifier {
  MyCaretakerController({required this.api});

  final MyCaretakerApi api;

  MyCaretakerLoadStatus _status = MyCaretakerLoadStatus.idle;
  MyCaretakerLoadStatus get status => _status;

  Caretaker? _record;
  Caretaker? get record => _record;

  String? _error;
  String? get error => _error;

  /// The last load failed because the server couldn't be reached (no
  /// internet, or the server is down), not because it answered with an error.
  bool _offline = false;
  bool get offline => _offline;

  Future<void> load() async {
    _status = MyCaretakerLoadStatus.loading;
    _error = null;
    _offline = false;
    notifyListeners();
    try {
      _record = await api.fetchMine();
      _status = MyCaretakerLoadStatus.ready;
    } on ApiException catch (error) {
      if (error.statusCode == 404) {
        _record = null;
        _status = MyCaretakerLoadStatus.notFound;
      } else {
        _error = describeError(error);
        _offline = error.statusCode == null;
        _status = MyCaretakerLoadStatus.error;
      }
    } catch (error) {
      _error = describeError(error);
      _offline = true;
      _status = MyCaretakerLoadStatus.error;
    }
    notifyListeners();
  }

  /// Re-reads the record without a loading state (e.g. to pick up the
  /// Owner's Care Planning switch); keeps the current one on failure.
  /// Not invited yet: also picks up a new invitation (the app's minute
  /// refresh), so it shows without a restart.
  Future<void> refreshSilently() async {
    if (_status != MyCaretakerLoadStatus.ready && _status != MyCaretakerLoadStatus.notFound) return;
    try {
      _record = await api.fetchMine();
      _status = MyCaretakerLoadStatus.ready;
      notifyListeners();
    } on ApiException catch (error) {
      if (error.statusCode == 404 && _status == MyCaretakerLoadStatus.ready) {
        _record = null;
        _status = MyCaretakerLoadStatus.notFound;
        notifyListeners();
      }
    } catch (_) {}
  }

  /// Accepts the pending invitation. The record transitions in place to
  /// `active` — no reload needed.
  Future<void> accept() async {
    _record = await api.accept();
    notifyListeners();
  }

  /// Declines the pending invitation. The caller is expected to sign the user
  /// out immediately after this succeeds (matches the Figma flow) — this
  /// controller just clears its own state so nothing stale lingers.
  Future<void> decline() async {
    await api.decline();
    _record = null;
    _status = MyCaretakerLoadStatus.idle;
    notifyListeners();
  }

  /// Phase 12 — fetches ONE SPECIFIC invitation by id (does not touch
  /// [record]/[status] at all — purely a lookup for [FarmInvitationScreen] to
  /// render its own live state, independent of whichever relationship this
  /// controller's own [record] currently holds).
  Future<Caretaker> fetchById(String id) => api.fetchById(id);

  /// Phase 12 — accepts one specific invitation by id (the notification-tap
  /// flow). Always re-resolves [record]/[status] via a full [load] afterward,
  /// rather than patching [record] in place: since at most one relationship
  /// can ever be active (the one-farm rule), accepting always makes this the
  /// caller's one true active relationship, and [load] correctly picks it as
  /// [record] regardless of whatever DIFFERENT relationship (e.g. another
  /// pending invitation on another farm) happened to be cached before —
  /// exactly what [CaretakerRootScreen] needs to reflect, and it is still
  /// mounted underneath the pushed [FarmInvitationScreen] to react to it.
  Future<Caretaker> acceptById(String id) async {
    final updated = await api.acceptById(id);
    await load();
    return updated;
  }

  /// Phase 12 — declines one specific invitation by id. Always re-resolves
  /// [record]/[status] via a full [load] afterward (not a bare local clear),
  /// so a caller with ANOTHER relationship left (another pending invitation,
  /// or — defensively — an active one) correctly re-lands on it instead of a
  /// stale/blank state, and one with nothing left correctly lands on
  /// `notFound`.
  Future<Caretaker> declineById(String id) async {
    final updated = await api.declineById(id);
    await load();
    return updated;
  }

  /// Phase 9 — requests to leave the current farm. Updates the record in
  /// place (its `leaveRequest` becomes pending) — no reload needed.
  Future<void> requestLeave() async {
    _record = await api.requestLeave();
    notifyListeners();
  }

  /// Phase 9 — cancels the caller's own pending leave request. Updates the
  /// record in place (`leaveRequest` clears back to null).
  Future<void> cancelLeaveRequest() async {
    _record = await api.cancelLeaveRequest();
    notifyListeners();
  }

  /// Drops cached state on sign-out / account switch, mirroring every other
  /// controller in the app.
  void reset() {
    if (_status == MyCaretakerLoadStatus.idle && _record == null) return;
    _status = MyCaretakerLoadStatus.idle;
    _record = null;
    _error = null;
    notifyListeners();
  }
}
