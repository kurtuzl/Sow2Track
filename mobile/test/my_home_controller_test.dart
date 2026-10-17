import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/state/my_home_controller.dart';

Future<String?> _noToken() async => null;

Sow _sow(String id) => Sow.fromJson({
      'id': id,
      'tagId': 'SW-$id',
      'breed': 'Landrace',
      'weight': '',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'assignedTo': 'caretaker-1',
      'ownerId': 'owner-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Breeding _breeding(
  String id,
  String sowId, {
  required String expectedFarrowingDate,
  String breedingDate = '2026-01-01',
  bool completed = false,
  String pregnancyStatus = 'confirmed',
}) =>
    Breeding.fromJson({
      'id': id,
      'sowId': sowId,
      'sowNumber': 'SW-$sowId',
      'breed': 'Landrace',
      'breedingDate': breedingDate,
      'gestationDays': 114,
      'expectedFarrowingDate': expectedFarrowingDate,
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': pregnancyStatus,
      'breedingAttempts': const [],
      'completed': completed,
      'ownerId': 'owner-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

HealthAssessment _assessment(
  String id,
  String breedingId,
  String sowId, {
  required String riskLevel,
  required String assessmentDate,
}) =>
    HealthAssessment.fromJson({
      'id': id,
      'breedingId': breedingId,
      'sowId': sowId,
      'sowNumber': 'SW-$sowId',
      'assessmentDate': assessmentDate,
      'gestationDay': 10,
      'appetite': 'normal',
      'activityLevel': 'normal',
      'movement': 'normal',
      'physicalCondition': 'no-concern',
      'behavior': 'normal',
      'otherSigns': 'none',
      'notes': '',
      'photos': const [],
      'riskLevel': riskLevel,
      'riskIndicators': const [],
      'recommendation': '',
      'submittedBy': 'caretaker-uid-1',
      'submittedByName': 'Maria',
      'ownerId': 'owner-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

class _FakeMyHomeApi extends MyHomeApi {
  _FakeMyHomeApi({
    this.sows = const [],
    this.breedings = const [],
    this.assessments = const [],
  }) : super(ApiClient(tokenProvider: _noToken));

  List<Sow> sows;
  List<Breeding> breedings;
  List<HealthAssessment> assessments;
  Object? failWith;

  String? lastFarrowedBreedingId;
  Map<String, Object?>? lastFarrowingArgs;

  @override
  Future<List<Sow>> mySows() async {
    if (failWith != null) throw failWith!;
    return sows;
  }

  @override
  Future<List<Breeding>> myBreedings() async {
    if (failWith != null) throw failWith!;
    return breedings;
  }

  @override
  Future<List<HealthAssessment>> myHealthAssessments() async {
    if (failWith != null) throw failWith!;
    return assessments;
  }

  @override
  Future<Breeding> recordFarrowing(
    String breedingId, {
    required String farrowingDate,
    required int totalBorn,
    required int bornAlive,
    required int stillborn,
    required int mummified,
    String? notes,
    List<String> completeVaccinationIds = const [],
    List<String> recordGivenNames = const [],
  }) async {
    if (failWith != null) throw failWith!;
    lastFarrowedBreedingId = breedingId;
    lastFarrowingArgs = {
      'farrowingDate': farrowingDate,
      'totalBorn': totalBorn,
      'bornAlive': bornAlive,
      'stillborn': stillborn,
      'mummified': mummified,
      'notes': notes,
    };
    // Mark the breeding completed in the fake's own backing list, so a
    // subsequent `load()` (triggered by the controller after this call)
    // reflects the server's canonical state, matching the real backend.
    breedings = [
      for (final b in breedings)
        if (b.id == breedingId)
          Breeding.fromJson({
            'id': b.id,
            'sowId': b.sowId,
            'sowNumber': b.sowNumber,
            'breed': b.breed,
            'breedingDate': b.breedingDate,
            'gestationDays': b.gestationDays,
            'expectedFarrowingDate': b.expectedFarrowingDate,
            'boarId': b.boarId,
            'notes': b.notes,
            'pregnancyStatus': b.pregnancyStatus,
            'breedingAttempts': const [],
            'completed': true,
            'ownerId': b.ownerId,
            'createdAt': '2026-01-01T00:00:00.000Z',
          })
        else
          b,
    ];
    return breedings.firstWhere((b) => b.id == breedingId);
  }
}

void main() {
  group('MyHomeController.load', () {
    test('zero assigned sows — ready with empty lists', () async {
      final api = _FakeMyHomeApi();
      final c = MyHomeController(api: api);

      await c.load();

      expect(c.status, MyHomeLoadStatus.ready);
      expect(c.confirmedBreedings, isEmpty);
      expect(c.assignedCount, 0);
    });

    test('one assigned sow — appears in confirmedBreedings', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
      );
      final c = MyHomeController(api: api);

      await c.load();

      expect(c.confirmedBreedings.map((b) => b.id), ['b1']);
      expect(c.assignedCount, 1);
    });

    test('multiple assigned sows — all appear', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1'), _sow('s2'), _sow('s3')],
        breedings: [
          _breeding('b1', 's1', expectedFarrowingDate: '2026-06-01'),
          _breeding('b2', 's2', expectedFarrowingDate: '2026-06-05'),
          _breeding('b3', 's3', expectedFarrowingDate: '2026-06-10'),
        ],
      );
      final c = MyHomeController(api: api);

      await c.load();

      expect(c.assignedCount, 3);
    });

    test('surfaces an API error and stays uninitialised', () async {
      final api = _FakeMyHomeApi()..failWith = ApiException('nope', statusCode: 500);
      final c = MyHomeController(api: api);

      await c.load();

      expect(c.status, MyHomeLoadStatus.error);
      expect(c.initialised, isFalse);
    });
  });

  group('MyHomeController.breedings / .sows (Phase 6 — Calendar)', () {
    test('breedings exposes the raw, unfiltered list — not just confirmedBreedings', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [
          _breeding('b1', 's1', expectedFarrowingDate: '2026-06-01', pregnancyStatus: 'pending'),
        ],
      );
      final c = MyHomeController(api: api);
      await c.load();

      // Excluded from confirmedBreedings (not "confirmed"), but still present
      // in the raw list Calendar's buildCalendarEvents wants.
      expect(c.confirmedBreedings, isEmpty);
      expect(c.breedings.map((b) => b.id), ['b1']);
    });

    test('sows exposes the raw assigned-sows list', () async {
      final api = _FakeMyHomeApi(sows: [_sow('s1'), _sow('s2')]);
      final c = MyHomeController(api: api);
      await c.load();

      expect(c.sows.map((s) => s.id), ['s1', 's2']);
    });
  });

  group('MyHomeController near-farrowing / overdue', () {
    test('categorises by days remaining exactly like BreedingController', () async {
      final today = nowInManila();
      String plusDays(int n) => dateString(today.add(Duration(days: n)));

      final api = _FakeMyHomeApi(
        sows: [_sow('s1'), _sow('s2'), _sow('s3')],
        breedings: [
          _breeding('near', 's1', expectedFarrowingDate: plusDays(3)), // near
          _breeding('overdue', 's2', expectedFarrowingDate: plusDays(-2)), // overdue
          _breeding('far', 's3', expectedFarrowingDate: plusDays(30)), // neither
        ],
      );
      final c = MyHomeController(api: api);
      await c.load();

      expect(c.nearFarrowingCount, 1);
      expect(c.overdueCount, 1);
      expect(c.assignedCount, 3);
    });
  });

  group('MyHomeController Today\'s Summary', () {
    test('not-yet-assessed count and high-risk count', () async {
      final today = todayString();
      final api = _FakeMyHomeApi(
        sows: [_sow('s1'), _sow('s2')],
        breedings: [
          _breeding('b1', 's1', expectedFarrowingDate: '2026-06-01'),
          _breeding('b2', 's2', expectedFarrowingDate: '2026-06-05'),
        ],
        assessments: [
          // b1 assessed today, high risk. b2 has no assessment today at all.
          _assessment('a1', 'b1', 's1', riskLevel: 'high', assessmentDate: today),
        ],
      );
      final c = MyHomeController(api: api);
      await c.load();

      expect(c.highRiskCount, 1);
      expect(c.notYetAssessedCount, 1); // only b2
      expect(c.latestAssessment('b1')?.riskLevel, 'high');
      expect(c.latestAssessment('b2'), isNull);
    });

    test('all stable — zero high risk', () async {
      final today = todayString();
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
        assessments: [
          _assessment('a1', 'b1', 's1', riskLevel: 'low', assessmentDate: today),
        ],
      );
      final c = MyHomeController(api: api);
      await c.load();

      expect(c.highRiskCount, 0);
      expect(c.notYetAssessedCount, 0);
    });
  });

  group('MyHomeController.recordFarrowing (Phase 7)', () {
    test('forwards every field to the API and reloads', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
      );
      final c = MyHomeController(api: api);
      await c.load();
      expect(c.confirmedBreedings.map((b) => b.id), ['b1']);

      final updated = await c.recordFarrowing(
        'b1',
        farrowingDate: '2026-06-01',
        totalBorn: 10,
        bornAlive: 8,
        stillborn: 1,
        mummified: 1,
        notes: 'Smooth farrowing',
      );

      expect(api.lastFarrowedBreedingId, 'b1');
      expect(api.lastFarrowingArgs, {
        'farrowingDate': '2026-06-01',
        'totalBorn': 10,
        'bornAlive': 8,
        'stillborn': 1,
        'mummified': 1,
        'notes': 'Smooth farrowing',
      });
      expect(updated.completed, isTrue);
    });

    test('a completed breeding drops out of confirmedBreedings after reload', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
      );
      final c = MyHomeController(api: api);
      await c.load();

      await c.recordFarrowing(
        'b1',
        farrowingDate: '2026-06-01',
        totalBorn: 10,
        bornAlive: 10,
        stillborn: 0,
        mummified: 0,
      );

      expect(c.confirmedBreedings, isEmpty);
      expect(c.breedings.single.completed, isTrue);
    });

    test('notes omitted passes null through', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
      );
      final c = MyHomeController(api: api);
      await c.load();

      await c.recordFarrowing(
        'b1',
        farrowingDate: '2026-06-01',
        totalBorn: 5,
        bornAlive: 5,
        stillborn: 0,
        mummified: 0,
      );

      expect(api.lastFarrowingArgs?['notes'], isNull);
    });

    test('propagates an API error without reloading', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
      );
      final c = MyHomeController(api: api);
      await c.load();

      api.failWith = ApiException('nope', statusCode: 409);

      await expectLater(
        c.recordFarrowing(
          'b1',
          farrowingDate: '2026-06-01',
          totalBorn: 1,
          bornAlive: 1,
          stillborn: 0,
          mummified: 0,
        ),
        throwsA(isA<ApiException>()),
      );
    });
  });

  group('MyHomeController.reset', () {
    test('clears cached data and load state', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
      );
      final c = MyHomeController(api: api);
      await c.load();

      c.reset();

      expect(c.confirmedBreedings, isEmpty);
      expect(c.initialised, isFalse);
      expect(c.status, MyHomeLoadStatus.idle);
    });
  });
}
