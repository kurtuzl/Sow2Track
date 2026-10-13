import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/state/my_sow_condition_controller.dart';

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
  String actionTaken = '',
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
      'actionTaken': actionTaken,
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

  Map<String, Object?>? lastCreateArgs;
  String? lastUpdateId;
  String? lastUpdateActionTaken;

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
  Future<HealthAssessment> createMyAssessment({
    required String breedingId,
    required String appetite,
    required String activityLevel,
    required String movement,
    required String physicalCondition,
    required String behavior,
    required String otherSigns,
    String? notes,
    List<String>? photos,
    String? actionTaken,
    String? taskId,
  }) async {
    if (failWith != null) throw failWith!;
    lastCreateArgs = {
      'breedingId': breedingId,
      'appetite': appetite,
      'activityLevel': activityLevel,
      'movement': movement,
      'physicalCondition': physicalCondition,
      'behavior': behavior,
      'otherSigns': otherSigns,
      'notes': notes,
      'photos': photos,
      'actionTaken': actionTaken,
    };
    final saved = _assessment(
      'new-1',
      breedingId,
      breedings.firstWhere((b) => b.id == breedingId).sowId,
      riskLevel: 'low',
      assessmentDate: '2026-02-01',
    );
    assessments = [...assessments, saved];
    return saved;
  }

  @override
  Future<HealthAssessment> updateMyAssessment(
    String id, {
    String? appetite,
    String? activityLevel,
    String? movement,
    String? physicalCondition,
    String? behavior,
    String? otherSigns,
    String? notes,
    List<String>? photos,
    String? actionTaken,
  }) async {
    if (failWith != null) throw failWith!;
    lastUpdateId = id;
    lastUpdateActionTaken = actionTaken;
    final updated = assessments.firstWhere((a) => a.id == id);
    assessments = [
      for (final a in assessments)
        if (a.id == id)
          _assessment(
            a.id,
            a.breedingId,
            a.sowId,
            riskLevel: a.riskLevel,
            assessmentDate: a.assessmentDate,
            actionTaken: actionTaken ?? a.actionTaken,
          )
        else
          a,
    ];
    return assessments.firstWhere((a) => a.id == updated.id);
  }
}

void main() {
  group('MySowConditionController.load', () {
    test('zero assigned sows — ready with empty rows', () async {
      final api = _FakeMyHomeApi();
      final c = MySowConditionController(api: api);

      await c.load();

      expect(c.status, MyConditionLoadStatus.ready);
      expect(c.rows, isEmpty);
      expect(c.counts, (low: 0, medium: 0, high: 0, none: 0));
    });

    test('one active confirmed breeding with no assessment — one "none" row',
        () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
      );
      final c = MySowConditionController(api: api);

      await c.load();

      expect(c.rows, hasLength(1));
      expect(c.rows.single.latest, isNull);
      expect(c.counts.none, 1);
    });

    test('a sow whose breeding is finished (weaned long ago) is Open — still listed', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [
          _breeding('b1', 's1', expectedFarrowingDate: '2026-06-01', completed: true),
        ],
      );
      final c = MySowConditionController(api: api);

      await c.load();

      expect(c.rows, hasLength(1));
      expect(c.rows.single.assessStage, 'open');
      expect(c.rows.single.stage, SowLifecycle.none);
      // Filed under her last cycle.
      expect(c.rows.single.breeding?.id, 'b1');
    });

    test('latest assessment (newest assessmentDate) drives the row risk band',
        () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
        assessments: [
          _assessment('a1', 'b1', 's1', riskLevel: 'low', assessmentDate: '2026-01-05'),
          _assessment('a2', 'b1', 's1', riskLevel: 'high', assessmentDate: '2026-01-10'),
        ],
      );
      final c = MySowConditionController(api: api);

      await c.load();

      expect(c.rows.single.latest?.id, 'a2');
      expect(c.rows.single.assessmentCount, 2);
      expect(c.counts.high, 1);
    });

    test('surfaces an API error and stays uninitialised', () async {
      final api = _FakeMyHomeApi()..failWith = ApiException('nope', statusCode: 500);
      final c = MySowConditionController(api: api);

      await c.load();

      expect(c.status, MyConditionLoadStatus.error);
      expect(c.initialised, isFalse);
    });
  });

  group('MySowConditionController.createAssessment (Phase 8)', () {
    test('forwards fields to createMyAssessment and reloads', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
      );
      final c = MySowConditionController(api: api);
      await c.load();

      final saved = await c.createAssessment(
        breedingId: 'b1',
        appetite: 'normal',
        activityLevel: 'normal',
        movement: 'normal',
        physicalCondition: 'no-concern',
        behavior: 'normal',
        otherSigns: 'none',
      );

      expect(api.lastCreateArgs?['breedingId'], 'b1');
      expect(saved.riskLevel, 'low');
      expect(c.rows.single.latest?.id, saved.id);
    });
  });

  group('MySowConditionController.updateAssessment — Action Taken', () {
    test('forwards actionTaken to updateMyAssessment and reloads', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
        assessments: [
          _assessment('a1', 'b1', 's1', riskLevel: 'low', assessmentDate: '2026-01-05'),
        ],
      );
      final c = MySowConditionController(api: api);
      await c.load();

      final updated = await c.updateAssessment('a1', actionTaken: 'Gave supplements');

      expect(api.lastUpdateId, 'a1');
      expect(api.lastUpdateActionTaken, 'Gave supplements');
      expect(updated.actionTaken, 'Gave supplements');
    });
  });

  group('MySowConditionController.reset', () {
    test('clears cached data and load state', () async {
      final api = _FakeMyHomeApi(
        sows: [_sow('s1')],
        breedings: [_breeding('b1', 's1', expectedFarrowingDate: '2026-06-01')],
      );
      final c = MySowConditionController(api: api);
      await c.load();

      c.reset();

      expect(c.rows, isEmpty);
      expect(c.initialised, isFalse);
      expect(c.status, MyConditionLoadStatus.idle);
    });
  });
}
