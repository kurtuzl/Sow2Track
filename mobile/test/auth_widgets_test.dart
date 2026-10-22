import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/shared/widgets/auth_error_banner.dart';
import 'package:mobile/shared/widgets/password_field.dart';
import 'package:mobile/shared/widgets/role_selector.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

Widget _wrap(Widget child) => ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        theme: Sow2TrackTheme.light(),
        home: Scaffold(body: Padding(padding: const EdgeInsets.all(16), child: child)),
      ),
    );

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('PasswordField obscures by default and toggles with the eye',
      (tester) async {
    await tester.pumpWidget(_wrap(PasswordField(controller: TextEditingController())));

    EditableText field() => tester.widget<EditableText>(find.byType(EditableText));
    expect(field().obscureText, isTrue);

    await tester.tap(find.byType(IconButton));
    await tester.pump();
    expect(field().obscureText, isFalse);

    await tester.tap(find.byType(IconButton));
    await tester.pump();
    expect(field().obscureText, isTrue);
  });

  testWidgets('RoleSelector: two role cards, the tapped one is reported', (tester) async {
    SignUpRole? picked;
    await tester.pumpWidget(_wrap(
      RoleSelector(
        labelKey: 'authSignInAs',
        value: SignUpRole.owner,
        onChanged: (role) => picked = role,
      ),
    ));

    expect(find.text('Sign in as'), findsOneWidget);
    expect(find.byKey(const Key('roleCard-owner')), findsOneWidget);
    expect(find.text('Owner'), findsOneWidget);
    expect(find.text('Caretaker'), findsOneWidget);

    await tester.tap(find.byKey(const Key('roleCard-caretaker')));
    expect(picked, SignUpRole.caretaker);
  });

  testWidgets('AuthErrorBanner renders the message', (tester) async {
    await tester.pumpWidget(_wrap(
      const AuthErrorBanner(message: 'Incorrect email or password.'),
    ));
    expect(find.text('Incorrect email or password.'), findsOneWidget);
  });
}
