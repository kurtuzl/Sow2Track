import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/breeding_controller.dart';

Future<String?> _noToken() async => null;

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi(this.data) : super(ApiClient(tokenProvider: _noToken));
  final List<Breeding> data;
  @override
  Future<List<Breeding>> list() async => data;
}

class _FakeSowApi extends SowApi {
  _FakeSowApi(this.data) : super(ApiClient(tokenProvider: _noToken));
  final List<Sow> data;
  @override
  Future<List<Sow>> list() async => data;
}

Breeding _breeding({
  required String id,
  required String breedingDate,
  required String efd,
  String? sowId,
  int gestationDays = 114,
  String status = 'confirmed',
  bool completed = false,
}) =>
    Breeding.fromJson({
      'id': id,
      'sowId': sowId ?? 'sow-$id',
      'sowNumber': 'SW-$id',
      'breed': 'Landrace',
      'breedingDate': breedingDate,
      'gestationDays': gestationDays,
      'expectedFarrowingDate': efd,
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': status,
      'breedingAttempts': const [],
      'completed': completed,
      'ownerId': 'owner-1',
    });

void main() {
  test('load populates and computes counts from real dates', () async {
    final today = nowInManila();
    String d(int offsetDays) => dateString(today.add(Duration(days: offsetDays)));

    final controller = BreedingController(
      sowApi: _FakeSowApi(const []),
      breedingApi: _FakeBreedingApi([
        _breeding(id: '1', breedingDate: d(-100), efd: d(14)), // in gestation
        _breeding(id: '2', breedingDate: d(-110), efd: d(4)), // near farrowing
        _breeding(id: '3', breedingDate: d(-120), efd: d(-3)), // overdue
        _breeding(
            id: '4', breedingDate: d(-30), efd: d(84), status: 'pending'),
        _breeding(
            id: '5',
            breedingDate: d(-200),
            efd: d(-80),
            completed: true), // farrowed
      ]),
    );

    await controller.load();

    expect(controller.initialised, isTrue);
    expect(controller.inGestationCount, 3);
    expect(controller.nearFarrowingCount, 1);
    expect(controller.overdueCount, 1);
    expect(controller.pendingBreedings.length, 1);
    expect(controller.confirmedBreedings.length, 3);
    expect(controller.farrowedBreedings.length, 1);
  });

  test('gestationDay and progressPercent track Philippine time', () async {
    final start = dateString(nowInManila().subtract(const Duration(days: 57)));
    final controller = BreedingController(
      sowApi: _FakeSowApi(const []),
      breedingApi: _FakeBreedingApi([
        _breeding(id: '1', breedingDate: start, efd: dateString(nowInManila())),
      ]),
    );
    await controller.load();
    final b = controller.confirmedBreedings.single;

    expect(controller.gestationDay(b), 57);
    expect(controller.progressPercent(b), 50); // 57 / 114
  });

  test('sowsWithoutActiveBreeding excludes archived and busy sows', () async {
    Sow sow(String id, {bool archived = false}) => Sow.fromJson({
          'id': id,
          'tagId': 'SW-$id',
          'breed': 'Yorkshire',
          'weight': '',
          'status': 'Open',
          'notes': '',
          'archived': archived,
          'ownerId': 'owner-1',
        });

    final controller = BreedingController(
      sowApi: _FakeSowApi([sow('a'), sow('b'), sow('c', archived: true)]),
      breedingApi: _FakeBreedingApi([
        _breeding(
            id: 'a',
            sowId: 'a',
            breedingDate: '2026-01-01',
            efd: '2026-04-25'),
      ]),
    );
    await controller.load();

    expect(
      controller.sowsWithoutActiveBreeding.map((s) => s.id),
      ['b'],
    );
  });

  test('reset clears cached breedings and sows on account change', () async {
    final controller = BreedingController(
      sowApi: _FakeSowApi(const []),
      breedingApi: _FakeBreedingApi([
        _breeding(id: '1', breedingDate: '2026-01-01', efd: '2026-04-25'),
      ]),
    );
    await controller.load();
    expect(controller.breedings, isNotEmpty);
    expect(controller.initialised, isTrue);

    controller.reset();

    expect(controller.breedings, isEmpty);
    expect(controller.sows, isEmpty);
    expect(controller.initialised, isFalse);
  });
}
