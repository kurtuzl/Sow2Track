import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/state/my_caretaker_controller.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker({
  String id = 'c1',
  String status = 'pending',
  String? farmName = 'Green Valley Farm',
  String? ownerName,
  Map<String, dynamic>? leaveRequest,
}) =>
    Caretaker.fromJson({
      'id': id,
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'status': status,
      'farrowingAccess': false,
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': status == 'active' ? '2026-01-02T00:00:00.000Z' : null,
      'farmId': 'farm-1',
      'farmName': farmName,
      'ownerName': ownerName,
      'leaveRequest': leaveRequest,
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi({this.record}) : super(ApiClient(tokenProvider: _noToken));

  Caretaker? record;
  Object? fetchError;
  bool failAccept = false;
  bool failDecline = false;
  bool failRequestLeave = false;
  bool failCancelLeave = false;
  int fetchCalls = 0;
  int acceptCalls = 0;
  int declineCalls = 0;
  int requestLeaveCalls = 0;
  int cancelLeaveCalls = 0;

  // Phase 12 — id-scoped invitation lookups/actions. Keyed by caretaker id,
  // independent of [record] (which represents whatever GET /me currently
  // resolves to) — a caller can have an invitation reachable by id here
  // without it being their "primary" [record] yet.
  final Map<String, Caretaker> byId = {};
  Object? fetchByIdError;
  Object? acceptByIdError;
  Object? declineByIdError;
  int fetchByIdCalls = 0;
  int acceptByIdCalls = 0;
  int declineByIdCalls = 0;
  List<String> fetchByIdIds = [];
  List<String> acceptByIdIds = [];
  List<String> declineByIdIds = [];

  @override
  Future<Caretaker> fetchMine() async {
    fetchCalls += 1;
    if (fetchError != null) throw fetchError!;
    if (record == null) {
      throw ApiException('No caretaker invitation found for this account.', statusCode: 404);
    }
    return record!;
  }

  @override
  Future<Caretaker> accept() async {
    acceptCalls += 1;
    if (failAccept) throw ApiException('nope');
    record = _caretaker(status: 'active', farmName: record?.farmName);
    return record!;
  }

  @override
  Future<Caretaker> decline() async {
    declineCalls += 1;
    if (failDecline) throw ApiException('nope');
    record = null;
    return _caretaker(status: 'declined');
  }

  @override
  Future<Caretaker> requestLeave() async {
    requestLeaveCalls += 1;
    if (failRequestLeave) throw ApiException('nope');
    record = _caretaker(
      status: 'active',
      farmName: record?.farmName,
      leaveRequest: {'status': 'pending', 'requestedAt': '2026-01-03T00:00:00.000Z'},
    );
    return record!;
  }

  @override
  Future<Caretaker> cancelLeaveRequest() async {
    cancelLeaveCalls += 1;
    if (failCancelLeave) throw ApiException('nope');
    record = _caretaker(status: 'active', farmName: record?.farmName);
    return record!;
  }

  @override
  Future<Caretaker> fetchById(String id) async {
    fetchByIdCalls += 1;
    fetchByIdIds.add(id);
    if (fetchByIdError != null) throw fetchByIdError!;
    final found = byId[id];
    if (found == null) {
      throw ApiException('Invitation not found.', statusCode: 404);
    }
    return found;
  }

  @override
  Future<Caretaker> acceptById(String id) async {
    acceptByIdCalls += 1;
    acceptByIdIds.add(id);
    if (acceptByIdError != null) throw acceptByIdError!;
    final current = byId[id];
    final updated = _caretaker(id: id, status: 'active', farmName: current?.farmName);
    byId[id] = updated;
    // Simulates the backend's one-farm rule: accepting makes this the
    // caller's one true active relationship, so a follow-up GET /me
    // (fetchMine, driven by the controller's own `load()`) now resolves here.
    record = updated;
    return updated;
  }

  @override
  Future<Caretaker> declineById(String id) async {
    declineByIdCalls += 1;
    declineByIdIds.add(id);
    if (declineByIdError != null) throw declineByIdError!;
    final current = byId[id];
    final updated = _caretaker(id: id, status: 'declined', farmName: current?.farmName);
    byId[id] = updated;
    if (record?.id == id) record = null;
    return updated;
  }
}

void main() {
  group('MyCaretakerController.load', () {
    test('ready with the caller\'s pending record', () async {
      final api = _FakeMyCaretakerApi(record: _caretaker());
      final controller = MyCaretakerController(api: api);

      await controller.load();

      expect(controller.status, MyCaretakerLoadStatus.ready);
      expect(controller.record?.status, CaretakerStatus.pending);
      expect(controller.record?.farmName, 'Green Valley Farm');
    });

    test('notFound on a 404 (no invitation for this account)', () async {
      final api = _FakeMyCaretakerApi(record: null);
      final controller = MyCaretakerController(api: api);

      await controller.load();

      expect(controller.status, MyCaretakerLoadStatus.notFound);
      expect(controller.record, isNull);
    });

    test('error on any other failure', () async {
      final api = _FakeMyCaretakerApi()..fetchError = ApiException('boom', statusCode: 500);
      final controller = MyCaretakerController(api: api);

      await controller.load();

      expect(controller.status, MyCaretakerLoadStatus.error);
      expect(controller.error, isNotNull);
    });
  });

  group('MyCaretakerController.accept', () {
    test('transitions the record to active in place', () async {
      final api = _FakeMyCaretakerApi(record: _caretaker());
      final controller = MyCaretakerController(api: api);
      await controller.load();

      await controller.accept();

      expect(controller.record?.status, CaretakerStatus.active);
      expect(api.acceptCalls, 1);
    });
  });

  group('MyCaretakerController.decline', () {
    test('clears the cached record', () async {
      final api = _FakeMyCaretakerApi(record: _caretaker());
      final controller = MyCaretakerController(api: api);
      await controller.load();

      await controller.decline();

      expect(controller.record, isNull);
      expect(controller.status, MyCaretakerLoadStatus.idle);
      expect(api.declineCalls, 1);
    });
  });

  group('MyCaretakerController.requestLeave (Phase 9)', () {
    test('sets a pending leaveRequest on the record in place', () async {
      final api = _FakeMyCaretakerApi(record: _caretaker(status: 'active'));
      final controller = MyCaretakerController(api: api);
      await controller.load();
      expect(controller.record?.leaveRequest, isNull);

      await controller.requestLeave();

      expect(controller.record?.leaveRequest?.isPending, isTrue);
      expect(api.requestLeaveCalls, 1);
    });

    test('propagates an API error without changing the record', () async {
      final api = _FakeMyCaretakerApi(record: _caretaker(status: 'active'))
        ..failRequestLeave = true;
      final controller = MyCaretakerController(api: api);
      await controller.load();

      await expectLater(controller.requestLeave(), throwsA(isA<ApiException>()));
      expect(controller.record?.leaveRequest, isNull);
    });
  });

  group('MyCaretakerController.cancelLeaveRequest (Phase 9)', () {
    test('clears the pending leaveRequest on the record in place', () async {
      final api = _FakeMyCaretakerApi(
        record: _caretaker(
          status: 'active',
          leaveRequest: {'status': 'pending', 'requestedAt': '2026-01-03T00:00:00.000Z'},
        ),
      );
      final controller = MyCaretakerController(api: api);
      await controller.load();
      expect(controller.record?.leaveRequest?.isPending, isTrue);

      await controller.cancelLeaveRequest();

      expect(controller.record?.leaveRequest, isNull);
      expect(api.cancelLeaveCalls, 1);
    });
  });

  group('MyCaretakerController.fetchById (Phase 12)', () {
    test('returns the specific invitation independent of the cached record', () async {
      final api = _FakeMyCaretakerApi(record: _caretaker(id: 'farm-a-inv'))
        ..byId['farm-b-inv'] = _caretaker(id: 'farm-b-inv', farmName: 'Blue Ridge Farm');
      final controller = MyCaretakerController(api: api);
      await controller.load();

      final result = await controller.fetchById('farm-b-inv');

      expect(result.id, 'farm-b-inv');
      expect(result.farmName, 'Blue Ridge Farm');
      // fetchById is a pure lookup — it must never touch the cached record.
      expect(controller.record?.id, 'farm-a-inv');
    });
  });

  group('MyCaretakerController.acceptById (Phase 12)', () {
    test('calls the API with the specific id and reloads the record to active', () async {
      final api = _FakeMyCaretakerApi()
        ..byId['farm-b-inv'] = _caretaker(id: 'farm-b-inv', farmName: 'Blue Ridge Farm');
      final controller = MyCaretakerController(api: api);
      await controller.load(); // record is null (notFound) beforehand

      final result = await controller.acceptById('farm-b-inv');

      expect(api.acceptByIdIds, ['farm-b-inv']);
      expect(result.status, CaretakerStatus.active);
      expect(controller.status, MyCaretakerLoadStatus.ready);
      expect(controller.record?.id, 'farm-b-inv');
      expect(controller.record?.status, CaretakerStatus.active);
    });

    test('propagates a 409 (stale invitation / one-farm rule) without changing the record', () async {
      final api = _FakeMyCaretakerApi(record: _caretaker(id: 'farm-a-inv', status: 'active'))
        ..acceptByIdError = ApiException('nope', statusCode: 409);
      final controller = MyCaretakerController(api: api);
      await controller.load();

      await expectLater(controller.acceptById('farm-b-inv'), throwsA(isA<ApiException>()));
      expect(controller.record?.id, 'farm-a-inv');
      expect(controller.record?.status, CaretakerStatus.active);
    });
  });

  group('MyCaretakerController.declineById (Phase 12)', () {
    test('reloads to notFound when the declined invitation IS the cached record', () async {
      final api = _FakeMyCaretakerApi(record: _caretaker(id: 'farm-a-inv'))
        ..byId['farm-a-inv'] = _caretaker(id: 'farm-a-inv');
      final controller = MyCaretakerController(api: api);
      await controller.load();

      await controller.declineById('farm-a-inv');

      expect(api.declineByIdIds, ['farm-a-inv']);
      expect(controller.record, isNull);
      expect(controller.status, MyCaretakerLoadStatus.notFound);
    });

    test('leaves an unrelated cached record untouched when declining a DIFFERENT invitation', () async {
      // Multi-invitation scenario: Farm A is the caller's cached primary
      // record; Farm B is a separate pending invitation reachable only by id
      // (e.g. via its own notification). Declining Farm B must never blank
      // out the still-valid Farm A record.
      final api = _FakeMyCaretakerApi(record: _caretaker(id: 'farm-a-inv'))
        ..byId['farm-b-inv'] = _caretaker(id: 'farm-b-inv', farmName: 'Blue Ridge Farm');
      final controller = MyCaretakerController(api: api);
      await controller.load();

      await controller.declineById('farm-b-inv');

      expect(api.declineByIdIds, ['farm-b-inv']);
      expect(controller.record?.id, 'farm-a-inv');
      expect(controller.record?.status, CaretakerStatus.pending);
    });
  });

  group('MyCaretakerController.reset', () {
    test('clears cached state and load status', () async {
      final api = _FakeMyCaretakerApi(record: _caretaker());
      final controller = MyCaretakerController(api: api);
      await controller.load();

      controller.reset();

      expect(controller.record, isNull);
      expect(controller.status, MyCaretakerLoadStatus.idle);
    });
  });
}
