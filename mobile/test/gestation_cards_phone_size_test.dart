// The In Gestation and Awaiting Check cards (same look as the Sows & Boars
// card) fit common phone widths — 360 dp (small Android) and 393 dp — with
// nothing spilling off the edge, even with a long sow number and a heat
// check box.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/home/widgets/awaiting_confirmation_card.dart';
import 'package:mobile/home/widgets/gestation_card.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/pregnancy_check_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/pregnancy_check_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;
ApiClient _client() => ApiClient(tokenProvider: _noToken);

class _BreedingApi extends BreedingApi {
  _BreedingApi() : super(_client());
  @override
  Future<List<Breeding>> list() async => const [];
}

class _SowApi extends SowApi {
  _SowApi() : super(_client());
  @override
  Future<List<Sow>> list() async => const [];
}

class _BoarApi extends BoarApi {
  _BoarApi() : super(_client());
  @override
  Future<List<Boar>> list() async => const [];
}

class _CheckApi extends PregnancyCheckApi {
  _CheckApi() : super(_client());
  @override
  Future<({List<PregnancyCheck> checks, List<OpenHeatTask> openTasks})> overview() async =>
      (checks: <PregnancyCheck>[], openTasks: <OpenHeatTask>[]);
}

Breeding _breeding(String id, {required int daysAgo, required String status}) {
  final bred = addCheckDays(todayString(), -daysAgo);
  return Breeding.fromJson({
    'id': id,
    'sowId': 'sow-$id',
    'sowNumber': 'SEP 21 - ASSIGN TO KURTAKER LONG NAME',
    'breed': 'Large White Landrace Cross',
    'breedingDate': bred,
    'gestationDays': 114,
    'expectedFarrowingDate': addCheckDays(bred, 114),
    'boarId': 'BR-1',
    'notes': '',
    'pregnancyStatus': status,
    'breedingAttempts': const [],
    'completed': false,
    'ownerId': 'owner-1',
  });
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  for (final width in [360.0, 393.0]) {
    testWidgets('fits a ${width.toInt()} dp phone', (tester) async {
      tester.view.physicalSize = Size(width * 3, 2400 * 3);
      tester.view.devicePixelRatio = 3;
      addTearDown(tester.view.reset);
      final api = _BreedingApi();
      final checks = PregnancyCheckController(api: _CheckApi());
      await checks.ensureLoaded();
      await tester.pumpWidget(MultiProvider(
        providers: [
          ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
          ChangeNotifierProvider(create: (_) => BreedingController(sowApi: _SowApi(), breedingApi: api)),
          ChangeNotifierProvider(create: (_) => BoarController(boarApi: _BoarApi(), breedingApi: api)),
          ChangeNotifierProvider<PregnancyCheckController>.value(value: checks),
        ],
        child: MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  GestationCard(breeding: _breeding('g1', daysAgo: 45, status: 'confirmed')),
                  const SizedBox(height: 12),
                  GestationCard(breeding: _breeding('g2', daysAgo: 120, status: 'confirmed')),
                  const SizedBox(height: 12),
                  AwaitingConfirmationCard(breeding: _breeding('a1', daysAgo: 20, status: 'pending')),
                ],
              ),
            ),
          ),
        ),
      ));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      // The new look is there: one big number, and the heat check timeline.
      expect(find.byKey(const Key('gestationCardMain')), findsNWidgets(2));
      expect(find.byKey(const Key('heatTimeline')), findsOneWidget);
      // Breed only under her name — never "First-time mother".
      expect(find.textContaining('First-time mother'), findsNothing);
      expect(find.text('Large White Landrace Cross'), findsWidgets);
    });
  }
}
