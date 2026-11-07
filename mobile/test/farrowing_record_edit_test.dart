// Correcting a recorded farrowing (Owner) — same as Web: Edit on the record;
// Remove only on her latest cycle, after asking.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/breeding/sheets/farrowing_record_sheet.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/breeding_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

Breeding _farrowed(String id, String bred) => Breeding.fromJson({
      'id': id,
      'sowId': 's1',
      'sowNumber': 'BELLA',
      'breed': 'Landrace',
      'breedingDate': bred,
      'gestationDays': 114,
      'expectedFarrowingDate': bred,
      'boarId': '',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': true,
      'farrowingDate': bred,
      'totalBorn': 12,
      'bornAlive': 11,
      'stillborn': 1,
      'mummified': 0,
      'ownerId': 'owner-1',
    });

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi(this.items) : super(ApiClient(tokenProvider: _noToken));
  final List<Breeding> items;
  final removed = <String>[];
  @override
  Future<List<Breeding>> list() async => items;
  @override
  Future<Breeding> deleteFarrowingRecord(String id, {String outcome = 'still-pregnant', String? lostDate}) async {
    removed.add(id);
    return items.first;
  }
}

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => const [];
}

Future<_FakeBreedingApi> _pump(WidgetTester tester, List<Breeding> items, Breeding open) async {
  final api = _FakeBreedingApi(items);
  final controller = BreedingController(sowApi: _FakeSowApi(), breedingApi: api);
  await controller.load();
  await tester.pumpWidget(MultiProvider(
    providers: [
      ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
      ChangeNotifierProvider.value(value: controller),
    ],
    child: MaterialApp(
      home: Scaffold(
        body: Builder(
          builder: (context) => TextButton(
            onPressed: () => openFarrowingRecordSheet(context, open),
            child: const Text('open'),
          ),
        ),
      ),
    ),
  ));
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return api;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  Future<void> openEdit(WidgetTester tester) async {
    await tester.ensureVisible(find.byKey(const Key('editFarrowingRecord')));
    await tester.tap(find.byKey(const Key('editFarrowingRecord')));
    await tester.pumpAndSettle();
  }

  testWidgets('her latest farrowing: one Edit; Remove is inside the form and asks what is true now', (tester) async {
    final latest = _farrowed('new', '2026-05-01');
    final api = await _pump(tester, [_farrowed('old', '2025-01-01'), latest], latest);
    expect(find.byKey(const Key('removeFarrowingRecord')), findsNothing); // not on the record
    await openEdit(tester);
    // Into the middle (the sheet's "↓ More below" sits at its bottom).
    await Scrollable.ensureVisible(tester.element(find.byKey(const Key('removeFarrowingRecord'))), alignment: 0.5);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('removeFarrowingRecord')));
    await tester.pumpAndSettle();
    expect(find.text("What's wrong with this record?"), findsOneWidget);
    // Bred May 1: far past Day 125 — she can't still be pregnant, so "I picked
    // the wrong sow" isn't shown and "She didn't farrow" is chosen.
    expect(find.byKey(const Key('removeFarrowing-still-pregnant')), findsNothing);
    await tester.tap(find.byKey(const Key('removeFarrowingYes')));
    await tester.pumpAndSettle();
    expect(api.removed, ['new']);
  });

  testWidgets('an older farrowing (bred again since): Edit only', (tester) async {
    final old = _farrowed('old', '2025-01-01');
    await _pump(tester, [old, _farrowed('new', '2026-05-01')], old);
    await openEdit(tester);
    expect(find.byKey(const Key('removeFarrowingRecord')), findsNothing);
  });
}
