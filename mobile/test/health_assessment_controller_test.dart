import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/health_assessment_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/health_assessment_controller.dart';

Future<String?> _noToken() async => null;

Map<String, dynamic> _assessmentJson({
  required String id,
  required String breedingId,
  required String sowId,
  String sowNumber = 'SW-001',
  String assessmentDate = '2026-09-05',
  String riskLevel = 'low',
  List<String> riskIndicators = const [],
}) =>
    {
      'id': id,
      'breedingId': breedingId,
      'sowId': sowId,
      'sowNumber': sowNumber,
      'assessmentDate': assessmentDate,
      'gestationDay': 30,
      'appetite': 'normal',
      'activityLevel': 'normal',
      'movement': 'normal',
      'physicalCondition': 'no-concern',
      'behavior': 'normal',
      'otherSigns': 'none',
      'notes': '',
      'photos': const [],
      'riskLevel': riskLevel,
      'riskIndicators': riskIndicators,
      'recommendation': 'Keep monitoring.',
      'submittedBy': 'uid-1',
      'submittedByName': 'Owner',
      'ownerId': 'uid-1',
      'createdAt': '2026-09-05T00:00:00.000Z',
    };

HealthAssessment _assessment({
  required String id,
  required String breedingId,
  required String sowId,
  String sowNumber = 'SW-001',
  String assessmentDate = '2026-09-05',
  String riskLevel = 'low',
  List<String> riskIndicators = const [],
}) =>
    HealthAssessment.fromJson(_assessmentJson(
      id: id,
      breedingId: breedingId,
      sowId: sowId,
      sowNumber: sowNumber,
      assessmentDate: assessmentDate,
      riskLevel: riskLevel,
      riskIndicators: riskIndicators,
    ));

Breeding _breeding({
  required String id,
  required String sowId,
  String sowNumber = 'SW-001',
  String pregnancyStatus = 'confirmed',
  bool completed = false,
  String breedingDate = '2026-08-01',
}) =>
    Breeding.fromJson({
      'id': id,
      'sowId': sowId,
      'sowNumber': sowNumber,
      'breed': 'Landrace',
      'breedingDate': breedingDate,
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-11-23',
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': pregnancyStatus,
      'breedingAttempts': const [],
      'completed': completed,
      'ownerId': 'uid-1',
      'createdAt': '2026-08-01T00:00:00.000Z',
    });

Sow _sow(String id, {String tagId = 'SW-001'}) => Sow.fromJson({
      'id': id,
      'tagId': tagId,
      'breed': 'Landrace',
      'weight': '',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'ownerId': 'uid-1',
    });

class _FakeAssessmentApi extends HealthAssessmentApi {
  _FakeAssessmentApi(this._store)
      : super(ApiClient(tokenProvider: _noToken));

  List<HealthAssessment> _store;
  int listCalls = 0;
  final List<Map<String, Object?>> creates = [];
  final List<String> deletes = [];
  int _seq = 0;

  @override
  Future<List<HealthAssessment>> list() async {
    listCalls++;
    return List.of(_store);
  }

  @override
  Future<HealthAssessment> create({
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
  }) async {
    creates.add({
      'breedingId': breedingId,
      'appetite': appetite,
      'photos': photos,
    });
    final created = HealthAssessment.fromJson({
      ..._assessmentJson(
        id: 'new-${++_seq}',
        breedingId: breedingId,
        sowId: 'resolved-by-backend',
        assessmentDate: '2026-09-06',
        riskLevel: appetite == 'no-appetite' ? 'high' : 'low',
      ),
      'photos': photos ?? const <String>[],
    });
    _store = [..._store, created];
    return created;
  }

  @override
  Future<HealthAssessment> update(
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
    final idx = _store.indexWhere((a) => a.id == id);
    final old = _store[idx];
    final updated = _assessment(
      id: old.id,
      breedingId: old.breedingId,
      sowId: old.sowId,
      assessmentDate: old.assessmentDate,
      riskLevel: appetite == 'no-appetite' ? 'high' : old.riskLevel,
    );
    _store = [..._store]..[idx] = updated;
    return updated;
  }

  @override
  Future<void> delete(String id) async {
    deletes.add(id);
    _store = _store.where((a) => a.id != id).toList();
  }
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi(this.store) : super(ApiClient(tokenProvider: _noToken));
  final List<Breeding> store;
  @override
  Future<List<Breeding>> list() async => List.of(store);
}

class _FakeSowApi extends SowApi {
  _FakeSowApi(this.store) : super(ApiClient(tokenProvider: _noToken));
  final List<Sow> store;
  @override
  Future<List<Sow>> list() async => List.of(store);
}

HealthAssessmentController _controller({
  List<HealthAssessment> assessments = const [],
  List<Breeding> breedings = const [],
  List<Sow> sows = const [],
}) =>
    HealthAssessmentController(
      assessmentApi: _FakeAssessmentApi([...assessments]),
      breedingApi: _FakeBreedingApi([...breedings]),
      sowApi: _FakeSowApi([...sows]),
    );

void main() {
  test('load pulls assessments + breedings + sows', () async {
    final c = _controller(
      assessments: [_assessment(id: 'a1', breedingId: 'b1', sowId: 's1')],
      breedings: [_breeding(id: 'b1', sowId: 's1')],
      sows: [_sow('s1')],
    );

    await c.load();

    expect(c.status, ConditionLoadStatus.ready);
    expect(c.initialised, isTrue);
    expect(c.assessments, hasLength(1));
    expect(c.breedings, hasLength(1));
    expect(c.sows, hasLength(1));
  });

  test(
      'assessmentsForBreeding keeps each gestation cycle separate — no mixing '
      'across a sow\'s cycles, even after one is completed', () async {
    // One sow, two cycles. Cycle b1 is completed/farrowed; cycle b2 is active.
    final c = _controller(
      assessments: [
        _assessment(
            id: 'a-old-1',
            breedingId: 'b1',
            sowId: 's1',
            assessmentDate: '2026-05-01'),
        _assessment(
            id: 'a-old-2',
            breedingId: 'b1',
            sowId: 's1',
            assessmentDate: '2026-05-08'),
        _assessment(
            id: 'a-new-1',
            breedingId: 'b2',
            sowId: 's1',
            assessmentDate: '2026-09-01'),
      ],
      breedings: [
        _breeding(id: 'b1', sowId: 's1', completed: true),
        _breeding(id: 'b2', sowId: 's1'),
      ],
      sows: [_sow('s1')],
    );

    await c.load();

    // The completed cycle still returns ONLY its own two assessments…
    expect(
      c.assessmentsForBreeding('b1').map((a) => a.id),
      ['a-old-2', 'a-old-1'], // newest first
    );
    // …and the active cycle returns ONLY its one assessment.
    expect(c.assessmentsForBreeding('b2').map((a) => a.id), ['a-new-1']);

    // The per-sow view still spans both cycles.
    expect(
      c.assessmentsForSow('s1').map((a) => a.id),
      ['a-new-1', 'a-old-2', 'a-old-1'],
    );
  });

  test('rows only include active confirmed gestations, ranked by latest risk',
      () async {
    final c = _controller(
      assessments: [
        _assessment(
            id: 'a-high', breedingId: 'b-high', sowId: 's2', riskLevel: 'high'),
        _assessment(
            id: 'a-low', breedingId: 'b-low', sowId: 's1', riskLevel: 'low'),
      ],
      breedings: [
        _breeding(id: 'b-low', sowId: 's1', sowNumber: 'SW-001'),
        _breeding(id: 'b-high', sowId: 's2', sowNumber: 'SW-002'),
        _breeding(id: 'b-done', sowId: 's3', completed: true),
        _breeding(id: 'b-pending', sowId: 's4', pregnancyStatus: 'pending'),
      ],
      sows: [_sow('s1'), _sow('s2', tagId: 'SW-002')],
    );

    await c.load();

    // completed + pending gestations are excluded.
    expect(c.rows.map((r) => r.breeding.id), ['b-high', 'b-low']);
    // high risk sorts above low.
    expect(c.rows.first.latest?.riskLevel, 'high');
    expect(c.counts, (low: 1, medium: 0, high: 1, none: 0));
  });

  test('a gestation with no assessment counts as "none"', () async {
    final c = _controller(
      breedings: [_breeding(id: 'b1', sowId: 's1')],
      sows: [_sow('s1')],
    );
    await c.load();
    expect(c.rows.single.latest, isNull);
    expect(c.counts, (low: 0, medium: 0, high: 0, none: 1));
  });

  test('createAssessment POSTs against the cycle and reloads', () async {
    final api = _FakeAssessmentApi([]);
    final c = HealthAssessmentController(
      assessmentApi: api,
      breedingApi: _FakeBreedingApi([_breeding(id: 'b1', sowId: 's1')]),
      sowApi: _FakeSowApi([_sow('s1')]),
    );
    await c.load();

    final saved = await c.createAssessment(
      breedingId: 'b1',
      appetite: 'no-appetite',
      activityLevel: 'normal',
      movement: 'normal',
      physicalCondition: 'no-concern',
      behavior: 'normal',
      otherSigns: 'none',
      notes: '  ',
    );

    expect(api.creates.single['breedingId'], 'b1');
    expect(saved.riskLevel, 'high');
    expect(api.listCalls, 2); // initial + reload
    expect(c.assessmentsForBreeding('b1'), hasLength(1));
  });

  test('createAssessment forwards captured photos, still linked to the cycle',
      () async {
    final api = _FakeAssessmentApi([]);
    final c = HealthAssessmentController(
      assessmentApi: api,
      breedingApi: _FakeBreedingApi([_breeding(id: 'b1', sowId: 's1')]),
      sowApi: _FakeSowApi([_sow('s1')]),
    );
    await c.load();

    final photos = [
      'data:image/jpeg;base64,AAAA',
      'data:image/jpeg;base64,BBBB',
    ];
    final saved = await c.createAssessment(
      breedingId: 'b1',
      appetite: 'normal',
      activityLevel: 'normal',
      movement: 'normal',
      physicalCondition: 'no-concern',
      behavior: 'normal',
      otherSigns: 'none',
      photos: photos,
    );

    expect(api.creates.single['photos'], photos);
    expect(saved.breedingId, 'b1');
    expect(saved.photos, photos);
    expect(c.assessmentsForBreeding('b1').single.photos, photos);
  });

  test('updateAssessment / deleteAssessment reload the list', () async {
    final api = _FakeAssessmentApi([
      _assessment(id: 'a1', breedingId: 'b1', sowId: 's1'),
    ]);
    final c = HealthAssessmentController(
      assessmentApi: api,
      breedingApi: _FakeBreedingApi([_breeding(id: 'b1', sowId: 's1')]),
      sowApi: _FakeSowApi([_sow('s1')]),
    );
    await c.load();

    await c.updateAssessment(
      'a1',
      appetite: 'no-appetite',
      activityLevel: 'normal',
      movement: 'normal',
      physicalCondition: 'no-concern',
      behavior: 'normal',
      otherSigns: 'none',
    );
    expect(c.assessmentsForBreeding('b1').single.riskLevel, 'high');

    await c.deleteAssessment('a1');
    expect(api.deletes, ['a1']);
    expect(c.assessments, isEmpty);
  });

  test('reset clears cached data so the next screen reloads fresh', () async {
    final c = _controller(
      assessments: [_assessment(id: 'a1', breedingId: 'b1', sowId: 's1')],
      breedings: [_breeding(id: 'b1', sowId: 's1')],
      sows: [_sow('s1')],
    );
    await c.load();
    expect(c.assessments, isNotEmpty);

    c.reset();

    expect(c.assessments, isEmpty);
    expect(c.breedings, isEmpty);
    expect(c.sows, isEmpty);
    expect(c.initialised, isFalse);
    expect(c.status, ConditionLoadStatus.idle);

    await c.ensureLoaded();
    expect(c.assessments, isNotEmpty);
  });

  test('load surfaces an API error and stays uninitialised', () async {
    final c = HealthAssessmentController(
      assessmentApi: _ThrowingAssessmentApi(),
      breedingApi: _FakeBreedingApi(const []),
      sowApi: _FakeSowApi(const []),
    );

    await c.load();

    expect(c.status, ConditionLoadStatus.error);
    expect(c.initialised, isFalse);
    expect(c.error, isNotNull);
  });
}

class _ThrowingAssessmentApi extends HealthAssessmentApi {
  _ThrowingAssessmentApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<HealthAssessment>> list() async =>
      throw ApiException('boom', statusCode: 500);
}
