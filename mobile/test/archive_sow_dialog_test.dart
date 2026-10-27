// "Archive this sow?" asks "Why is she leaving?" — Archive waits for an
// answer and returns it; Cancel returns nothing. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/state/auth_controller.dart';

import 'package:mobile/sow/widgets/archive_sow_dialog.dart';

import 'test_helpers/fake_auth.dart';

Widget _app(Widget home) => ChangeNotifierProvider<AuthController>.value(
  value: fakeAuthController(),
  child: MaterialApp(home: home),
);

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  Future<ArchiveChoice?> open(WidgetTester tester, {String? warning}) async {
    ArchiveChoice? result = (reason: 'untouched', note: null);
    await tester.pumpWidget(
      _app(
        Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () async => result = await showArchiveSowDialog(
                context,
                warning: warning,
              ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    return result;
  }

  testWidgets('Archive waits for a reason, then returns it', (tester) async {
    ArchiveChoice? result;
    await tester.pumpWidget(
      _app(
        Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () async => result = await showArchiveSowDialog(
                context,
                warning: 'She is pregnant',
              ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    expect(find.text('Why is she leaving?'), findsOneWidget);
    expect(find.text('She is pregnant'), findsOneWidget);
    expect(
      tester
          .widget<ElevatedButton>(find.byKey(const Key('archiveConfirm')))
          .onPressed,
      isNull,
    );

    await tester.tap(find.byKey(const Key('archiveReason-died')));
    await tester.pump();
    expect(
      tester
          .widget<ElevatedButton>(find.byKey(const Key('archiveConfirm')))
          .onPressed,
      isNotNull,
    );
    await tester.tap(find.byKey(const Key('archiveConfirm')));
    await tester.pumpAndSettle();
    expect(result?.reason, 'died');
    expect(result?.note, isNull);
  });

  testWidgets('Other: Archive waits for why she is leaving, typed — and returns it', (tester) async {
    ArchiveChoice? result;
    await tester.pumpWidget(
      _app(
        Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () async => result = await showArchiveSowDialog(context),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('archiveReason-other')));
    await tester.pumpAndSettle();
    final archive = find.byKey(const Key('archiveConfirm'));
    expect(tester.widget<ElevatedButton>(archive).onPressed, isNull);
    await tester.enterText(find.byKey(const Key('archiveNote')), '  Given to a relative ');
    await tester.pumpAndSettle();
    await tester.tap(archive);
    await tester.pumpAndSettle();
    expect(result?.reason, 'other');
    expect(result?.note, 'Given to a relative');
  });

  testWidgets('"Sow died?" on a card: Died is already picked — Archive is ready', (tester) async {
    ArchiveChoice? result;
    await tester.pumpWidget(
      _app(
        Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () async => result = await showArchiveSowDialog(context, initialReason: 'died'),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    final archive = find.byKey(const Key('archiveConfirm'));
    expect(tester.widget<ElevatedButton>(archive).onPressed, isNotNull);
    await tester.tap(archive);
    await tester.pumpAndSettle();
    expect(result?.reason, 'died');
  });

  testWidgets('fits a 360 dp phone; Cancel returns nothing', (tester) async {
    tester.view.physicalSize = const Size(360 * 3, 640 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await open(
      tester,
      warning: 'BELLA is pregnant (Day 45). Archiving ends this pregnancy: her plans and reminders stop.',
    );
    expect(tester.takeException(), isNull);
    for (final r in archiveReasons) {
      expect(find.byKey(Key('archiveReason-$r')), findsOneWidget);
    }
    await tester.ensureVisible(find.text('Cancel'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('archiveSowDialog')), findsNothing);
  });
}
