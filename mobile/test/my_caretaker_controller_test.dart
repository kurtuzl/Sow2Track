import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/state/my_caretaker_controller.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker({
  String status = 'pending',
  String? farmName = 'Green Valley Farm',
  Map<String, dynamic>? leaveRequest,
}) =>
    Caretaker.fromJson({
      'id': 'c1',
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'status': status,
      'farrowingAccess': false,
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': status == 'active' ? '2026-01-02T00:00:00.000Z' : null,
      'farmId': 'farm-1',
      'farmName': farmName,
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
