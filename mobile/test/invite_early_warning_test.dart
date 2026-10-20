// Invite a caretaker: the email is checked while typing — a full email, and
// not someone already invited or on the team — so Invite never fails with a
// surprise after the tap. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/sheets/invite_caretaker_sheet.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/services/caretaker_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key] ?? key;
  return values == null ? template : formatTranslation(template, values);
}

class _FakeCaretakerApi extends CaretakerApi {
  _FakeCaretakerApi() : super(ApiClient(tokenProvider: _noToken));
  int invites = 0;
  @override
  Future<List<Caretaker>> list() async => [
        Caretaker.fromJson({
          'id': 'c1',
          'ownerId': 'owner-1',
          'email': 'maria@farm.com',
          'name': 'Maria',
          'status': 'active',
          'invitedAt': '2026-01-01T00:00:00.000Z',
          'farmId': 'farm-1',
          'createdAt': '2026-01-01T00:00:00.000Z',
        }),
      ];
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('a used email (any case) or a half-typed one is said while typing; Invite waits', (tester) async {
    final controller = CaretakerController(caretakerApi: _FakeCaretakerApi());
    await controller.load();
    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
          ChangeNotifierProvider.value(value: controller),
        ],
        child: MaterialApp(
          theme: Sow2TrackTheme.light(),
          home: Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () => openInviteCaretakerSheet(context),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    final invite = find.widgetWithText(ElevatedButton, _en('inviteCaretaker'));
    // Empty: Invite says so, in red.
    await tester.tap(invite);
    await tester.pumpAndSettle();
    expect(find.text(_en('emailRequired')), findsOneWidget);

    await tester.enterText(find.byType(TextFormField), 'MARIA@farm.com');
    await tester.pumpAndSettle();
    expect(find.text(_en('emailAlreadyInvited', {'email': 'MARIA@farm.com'})), findsOneWidget);
    expect(tester.widget<ElevatedButton>(invite).onPressed, isNull);

    await tester.enterText(find.byType(TextFormField), 'juan@farm');
    await tester.pumpAndSettle();
    expect(tester.widget<ElevatedButton>(invite).onPressed, isNull);

    await tester.enterText(find.byType(TextFormField), 'juan@farm.com');
    await tester.pumpAndSettle();
    expect(tester.widget<ElevatedButton>(invite).onPressed, isNotNull);
  });
}
