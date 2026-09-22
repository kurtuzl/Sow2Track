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

  Future<void> load() async {
    _status = MyCaretakerLoadStatus.loading;
    _error = null;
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
        _status = MyCaretakerLoadStatus.error;
      }
    } catch (error) {
      _error = describeError(error);
      _status = MyCaretakerLoadStatus.error;
    }
    notifyListeners();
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
