// Owner-side CaretakerController tests — Phase 3 (Caretaker Access
// redesign) additions only. Same fake-subclass convention as
// my_caretaker_controller_test.dart: a fake extends the real API class and
// overrides each method, rather than a mocking framework.

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/services/caretaker_api.dart';
import 'package:mobile/state/caretaker_controller.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker({String id = 'c1', bool canRecordFarrowing = false}) =>
    Caretaker.fromJson({
      'id': id,
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'name': 'Maria',
      'status': 'active',
      'canRecordFarrowing': canRecordFarrowing,
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': '2026-01-02T00:00:00.000Z',
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

class _FakeCaretakerApi extends CaretakerApi {
  _FakeCaretakerApi({required this.listResult}) : super(ApiClient(tokenProvider: _noToken));

  List<Caretaker> listResult;
  Object? setFarrowingPermissionError;
  int setFarrowingPermissionCalls = 0;
  String? lastId;
  bool? lastValue;

  @override
  Future<List<Caretaker>> list() async => listResult;

  @override
  Future<Caretaker> setFarrowingPermission(String id, bool canRecordFarrowing) async {
    setFarrowingPermissionCalls += 1;
    lastId = id;
    lastValue = canRecordFarrowing;
    if (setFarrowingPermissionError != null) throw setFarrowingPermissionError!;
    final updated = _caretaker(id: id, canRecordFarrowing: canRecordFarrowing);
    listResult = [updated];
    return updated;
  }
}

void main() {
  group('CaretakerController.setFarrowingPermission', () {
    test('sends the correct id and value, then reloads so byId reflects it', () async {
      final api = _FakeCaretakerApi(listResult: [_caretaker(canRecordFarrowing: false)]);
      final controller = CaretakerController(caretakerApi: api);
      await controller.load();

      await controller.setFarrowingPermission('c1', true);

      expect(api.setFarrowingPermissionCalls, 1);
      expect(api.lastId, 'c1');
      expect(api.lastValue, true);
      expect(controller.byId('c1')?.canRecordFarrowing, true);
    });

    test('turning it back off sends false', () async {
      final api = _FakeCaretakerApi(listResult: [_caretaker(canRecordFarrowing: true)]);
      final controller = CaretakerController(caretakerApi: api);
      await controller.load();

      await controller.setFarrowingPermission('c1', false);

      expect(api.lastValue, false);
      expect(controller.byId('c1')?.canRecordFarrowing, false);
    });

    test('propagates an API error without silently succeeding', () async {
      final api = _FakeCaretakerApi(listResult: [_caretaker(canRecordFarrowing: false)])
        ..setFarrowingPermissionError = ApiException('nope');
      final controller = CaretakerController(caretakerApi: api);
      await controller.load();

      await expectLater(
        () => controller.setFarrowingPermission('c1', true),
        throwsA(isA<ApiException>()),
      );
      // The reload step is never reached on failure — the cached value is
      // whatever it was before the attempted change.
      expect(controller.byId('c1')?.canRecordFarrowing, false);
    });
  });
}
