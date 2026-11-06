import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/sow_controller.dart';

Future<String?> _noToken() async => null;

// Mirrors SowApi.update's private `_unset` sentinel (library-private, so the
// fake below needs its own copy to keep a compatible override signature).
const Object _unset = Object();

Sow _sow({
  required String id,
  String? tagId,
  String breed = 'Yorkshire',
  String status = Sow.statusOpen,
  String weight = '',
  String notes = '',
  bool archived = false,
  String? archivedAt,
}) =>
    Sow.fromJson({
      'id': id,
      'tagId': tagId ?? 'SW-$id',
      'breed': breed,
      'weight': weight,
      'status': status,
      'notes': notes,
      'archived': archived,
      'archivedAt': archivedAt,
      'ownerId': 'owner-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Breeding _breeding({
  required String id,
  required String sowId,
  required String breedingDate,
  String efd = '2026-06-01',
  int gestationDays = 114,
  String status = 'confirmed',
  bool completed = false,
  String? createdAt,
}) =>
    Breeding.fromJson({
      'id': id,
      'sowId': sowId,
      'sowNumber': 'SW-$sowId',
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
      'createdAt': ?createdAt,
    });

class _FakeSowApi extends SowApi {
  _FakeSowApi(this._store) : super(ApiClient(tokenProvider: _noToken));

  List<Sow> _store;
  int listCalls = 0;
  bool failList = false;
  final List<Map<String, Object?>> creates = [];
  final List<Map<String, Object?>> updates = [];
  final List<String> deletes = [];

  @override
  Future<List<Sow>> list() async {
    listCalls++;
    if (failList) throw ApiException('You do not have permission.', statusCode: 403);
    return List.of(_store);
  }

  @override
  Future<Sow> create({
    required String tagId,
    String? breed,
    String? weight,
    String? notes,
    int? previousGestationDays,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    creates.add({'tagId': tagId, 'breed': breed, 'weight': weight, 'notes': notes});
    final created = _sow(
      id: 'new-${creates.length}',
      tagId: tagId,
      breed: breed ?? '',
      weight: weight ?? '',
      notes: notes ?? '',
    );
    _store = [..._store, created];
    return created;
  }

  @override
  Future<Sow> update(
    String id, {
    String? tagId,
    String? breed,
    String? weight,
    String? notes,
    int? previousGestationDays,
    bool clearPreviousGestationDays = false,
    bool? archived,
    String? archiveReason,
    String? archiveNote,
    String? leftOn,
    String? archiveWhy,
    Object? assignedTo = _unset,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    updates.add({
      'archiveReason': archiveReason,
      'leftOn': leftOn,
      'archiveWhy': archiveWhy,
      'archiveNote': archiveNote,
      'id': id,
      'tagId': tagId,
      'breed': breed,
      'weight': weight,
      'notes': notes,
      'archived': archived,
      if (!identical(assignedTo, _unset)) 'assignedTo': assignedTo,
    });
    _store = _store.map((s) {
      if (s.id != id) return s;
      return Sow.fromJson({
        'id': s.id,
        'tagId': tagId ?? s.tagId,
        'breed': breed ?? s.breed,
        'weight': weight ?? s.weight,
        'status': s.status,
        'notes': notes ?? s.notes,
        'archived': archived ?? s.archived,
        'archivedAt': (archived ?? s.archived) ? '2026-03-01T00:00:00.000Z' : null,
        'assignedTo': identical(assignedTo, _unset) ? s.assignedTo : assignedTo,
        'ownerId': s.ownerId,
        'createdAt': '2026-01-01T00:00:00.000Z',
      });
    }).toList();
    return _store.firstWhere((s) => s.id == id);
  }

  @override
  Future<void> delete(String id) async {
    deletes.add(id);
    _store = _store.where((s) => s.id != id).toList();
  }
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi(this.data) : super(ApiClient(tokenProvider: _noToken));

  final List<Breeding> data;
  int listCalls = 0;

  @override
  Future<List<Breeding>> list() async {
    listCalls++;
    return List.of(data);
  }
}

void main() {
  test('load populates the herd and reports ready', () async {
    final api = _FakeSowApi([_sow(id: '1'), _sow(id: '2')]);
    final c = SowController(sowApi: api, breedingApi: _FakeBreedingApi(const []));

    expect(c.status, SowLoadStatus.idle);
    await c.load();

    expect(c.initialised, isTrue);
    expect(c.status, SowLoadStatus.ready);
    expect(c.sows.length, 2);
    expect(c.error, isNull);
  });

  test('load surfaces an API error and stays uninitialised', () async {
    final api = _FakeSowApi([])..failList = true;
    final c = SowController(sowApi: api, breedingApi: _FakeBreedingApi(const []));

    await c.load();

    expect(c.status, SowLoadStatus.error);
    expect(c.initialised, isFalse);
    expect(c.error, contains('permission'));
  });

  test('reset clears the cached herd so the next screen reloads fresh', () async {
    final api = _FakeSowApi([_sow(id: '1'), _sow(id: '2')]);
    final c = SowController(sowApi: api, breedingApi: _FakeBreedingApi(const []));
    await c.load();
    expect(c.sows.length, 2);
    expect(c.initialised, isTrue);

    c.reset();

    expect(c.sows, isEmpty);
    expect(c.initialised, isFalse);
    expect(c.status, SowLoadStatus.idle);

    // ensureLoaded now re-fetches (previous account's data is gone).
    await c.ensureLoaded();
    expect(c.sows.length, 2);
    expect(api.listCalls, 2);
  });

  test('stats and filters use active (non-archived) sows only', () async {
    final api = _FakeSowApi([
      _sow(id: '1', status: Sow.statusInGestation, breed: 'Yorkshire'),
      _sow(id: '2', status: Sow.statusOpen, breed: 'Landrace'),
      _sow(id: '3', status: Sow.statusInGestation, breed: 'Yorkshire'),
      _sow(id: '4', status: Sow.statusOpen, archived: true),
    ]);
    final c = SowController(sowApi: api, breedingApi: _FakeBreedingApi(const []));
    await c.load();

    expect(c.inGestationCount, 2);
    expect(c.openCount, 1); // archived Open sow excluded
    expect(c.activeSows.length, 3);
    expect(c.archivedSows.single.id, '4');

    // search matches her ID (and how she looks / her pen), case-insensitive —
    // not her breed
    expect(c.filterActive('landrace'), isEmpty);
    expect(c.filterActive('SW-1').map((s) => s.id), ['1']);
    expect(c.filterActive('').length, 3);
  });

  test('createSow calls POST then reloads the list', () async {
    final api = _FakeSowApi([_sow(id: '1')]);
    final c = SowController(sowApi: api, breedingApi: _FakeBreedingApi(const []));
    await c.load();
    final callsBefore = api.listCalls;

    await c.createSow(tagId: 'SW-99', breed: 'Landrace', weight: '150');

    expect(api.creates.single['tagId'], 'SW-99');
    expect(api.creates.single['weight'], '150');
    expect(api.listCalls, callsBefore + 1); // refreshed after the mutation
    expect(c.sows.any((s) => s.tagId == 'SW-99'), isTrue);
  });

  test('archive / restore send the archived flag and reload', () async {
    final api = _FakeSowApi([_sow(id: '1')]);
    final c = SowController(sowApi: api, breedingApi: _FakeBreedingApi(const []));
    await c.load();

    await c.archiveSow('1', reason: 'died', leftOn: '2026-11-03', why: 'sick', note: 'Found weak');
    expect(api.updates.last['archived'], isTrue);
    expect(api.updates.last['archiveReason'], 'died');
    expect(api.updates.last['leftOn'], '2026-11-03');
    expect(api.updates.last['archiveWhy'], 'sick');
    expect(api.updates.last['archiveNote'], 'Found weak');
    expect(c.archivedSows.single.id, '1');

    await c.restoreSow('1');
    expect(api.updates.last['archived'], isFalse);
    expect(c.archivedSows, isEmpty);
  });

  test('assignSow sends assignedTo and reloads', () async {
    final api = _FakeSowApi([_sow(id: '1')]);
    final c = SowController(sowApi: api, breedingApi: _FakeBreedingApi(const []));
    await c.load();
    final callsBefore = api.listCalls;

    await c.assignSow('1', 'caretaker-1');

    expect(api.updates.last['assignedTo'], 'caretaker-1');
    expect(api.listCalls, callsBefore + 1);
    expect(c.sows.single.assignedTo, 'caretaker-1');
  });

  test('assignSow with null clears the assignment', () async {
    final api = _FakeSowApi([_sow(id: '1')]);
    final c = SowController(sowApi: api, breedingApi: _FakeBreedingApi(const []));
    await c.load();
    await c.assignSow('1', 'caretaker-1');

    await c.assignSow('1', null);

    expect(api.updates.last['assignedTo'], isNull);
    expect(c.sows.single.assignedTo, isNull);
  });

  test('deleteSow calls DELETE then reloads', () async {
    final api = _FakeSowApi([_sow(id: '1'), _sow(id: '2')]);
    final c = SowController(sowApi: api, breedingApi: _FakeBreedingApi(const []));
    await c.load();

    await c.deleteSow('1');

    expect(api.deletes, ['1']);
    expect(c.sows.map((s) => s.id), ['2']);
  });

  test('loadSowBreedings fetches, filters by sow, and orders by cycle number '
      '(createdAt) descending', () async {
    final breedingApi = _FakeBreedingApi([
      _breeding(
          id: 'a',
          sowId: '1',
          breedingDate: '2026-01-01',
          createdAt: '2026-01-02T00:00:00.000Z',
          completed: true),
      _breeding(
          id: 'b',
          sowId: '1',
          breedingDate: '2026-03-01',
          createdAt: '2026-03-02T00:00:00.000Z',
          completed: true),
      _breeding(
          id: 'c',
          sowId: '2',
          breedingDate: '2026-02-01',
          createdAt: '2026-02-02T00:00:00.000Z',
          completed: true),
    ]);
    final c = SowController(sowApi: _FakeSowApi([]), breedingApi: breedingApi);

    final list = await c.loadSowBreedings('1');

    // a = Cycle #1, b = Cycle #2 -> highest first.
    expect(list.map((b) => b.id), ['b', 'a']);
    expect(breedingApi.listCalls, 1);
  });

  test('loadSowBreedings: the current cycle is the newest and appears first, '
      'even with the oldest breedingDate; finished cycles go by breeding date '
      '(reported real data)',
      () async {
    final breedingApi = _FakeBreedingApi([
      _breeding(
          id: 'c1',
          sowId: '1',
          breedingDate: '2026-08-28',
          createdAt: '2026-08-28T12:55:00.000Z',
          completed: true),
      _breeding(
          id: 'c2',
          sowId: '1',
          breedingDate: '2026-08-28',
          createdAt: '2026-08-28T14:37:00.000Z',
          completed: true),
      _breeding(
          id: 'c3',
          sowId: '1',
          breedingDate: '2026-08-07',
          createdAt: '2026-08-30T09:56:00.000Z',
          completed: true),
      // Active / In Gestation — always the newest, whatever its breedingDate.
      _breeding(
          id: 'c4',
          sowId: '1',
          breedingDate: '2026-07-15',
          createdAt: '2026-08-30T13:41:00.000Z',
          completed: false),
    ]);
    final c = SowController(sowApi: _FakeSowApi([]), breedingApi: breedingApi);

    final list = await c.loadSowBreedings('1');

    // Newest first: the current cycle, then Aug 28 (entered later), Aug 28,
    // then Aug 7 (bred earliest).
    expect(list.map((b) => b.id), ['c4', 'c2', 'c1', 'c3']);
  });

  test(
      'loadSowBreedings puts the higher cycle number first even when dates tie '
      '(most recently created is the later cycle)', () async {
    final breedingApi = _FakeBreedingApi([
      _breeding(
        id: 'first',
        sowId: '1',
        breedingDate: '2026-02-01',
        createdAt: '2026-02-01T08:00:00.000Z',
      ),
      _breeding(
        id: 'second',
        sowId: '1',
        breedingDate: '2026-02-01',
        createdAt: '2026-02-01T12:00:00.000Z',
      ),
    ]);
    final c = SowController(sowApi: _FakeSowApi([]), breedingApi: breedingApi);

    final list = await c.loadSowBreedings('1');

    // Same breeding date -> the later-created record is the newer cycle.
    expect(list.map((b) => b.id), ['second', 'first']);
  });

  test('gestationDay and progressPercent track Philippine time', () async {
    final start = dateString(nowInManila().subtract(const Duration(days: 57)));
    final c = SowController(
      sowApi: _FakeSowApi([]),
      breedingApi: _FakeBreedingApi(const []),
    );
    final b = _breeding(id: '1', sowId: '1', breedingDate: start);

    expect(c.gestationDay(b), 57);
    expect(c.progressPercent(b), 50); // 57 / 114
  });
}
