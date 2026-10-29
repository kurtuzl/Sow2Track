// Settings → Help & Support (the team email — no example phone number) and the User Guide: the
// Owner's 12 topics, the Caretaker's 9, button names in the chosen language.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/i18n/translations.dart';
import 'package:mobile/settings/sheets/about_sheet.dart';
import 'package:mobile/settings/sheets/help_support_sheet.dart';
import 'package:mobile/settings/user_guide/user_guide_content.dart';
import 'package:mobile/settings/user_guide/user_guide_screen.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<void> _pumpButton(WidgetTester tester, AuthController auth, void Function(BuildContext) onTap) async {
  tester.view.physicalSize = const Size(390, 1400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: auth,
      child: MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(onPressed: () => onTap(context), child: const Text('open')),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('the guides: Owner 12 topics, Caretaker 9, in both languages', () {
    expect(userGuideFor(caretaker: false, language: 'en'), hasLength(12));
    expect(userGuideFor(caretaker: false, language: 'tl'), hasLength(12));
    expect(userGuideFor(caretaker: true, language: 'en'), hasLength(9));
    expect(userGuideFor(caretaker: true, language: 'tl'), hasLength(9));
  });

  testWidgets('Help & Support shows the team email, no example phone number', (tester) async {
    await _pumpButton(tester, fakeOwnerAuthController(), openHelpSupportSheet);
    expect(find.text('sow2track.capstone@outlook.ph'), findsOneWidget);
    expect(find.text('(02) 8888-6236'), findsNothing);
    expect(find.byKey(const Key('helpUserGuide')), findsOneWidget);
  });

  testWidgets('About names who made it', (tester) async {
    await _pumpButton(tester, fakeOwnerAuthController(), openAboutSheet);
    expect(find.text('Made by APA Technologies'), findsOneWidget);
  });

  testWidgets("the Owner's guide: tap a topic to open it; the Tasks topic lists the task kinds", (tester) async {
    await _pumpButton(tester, fakeOwnerAuthController(), openUserGuide);
    expect(find.byKey(const Key('userGuide')), findsOneWidget);
    await tester.scrollUntilVisible(find.byKey(const Key('guideTopic-8')), 200);
    await tester.tap(find.byKey(const Key('guideTopic-8')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('guideKinds')), findsOneWidget);
  });

  testWidgets("the Caretaker's guide in Tagalog uses the app's Tagalog button names", (tester) async {
    final auth = fakeCaretakerAuthController();
    await auth.setLanguage('tl');
    await _pumpButton(tester, auth, openUserGuide);
    // Topic 1 is open: "Tap Create an account and choose Caretaker", in Tagalog.
    expect(find.textContaining(kTranslations['tl']!['authCreateAnAccount']!, findRichText: true), findsWidgets);
    expect(find.byKey(const Key('guideTopic-9')), findsOneWidget);
  });
}
