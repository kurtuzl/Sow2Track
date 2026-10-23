// Login, sign-up and reset errors follow EN/TL (test case 32 + 1).

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/api_exception.dart';
import 'package:mobile/core/auth_error_messages.dart';

void main() {
  test('login errors in English and Tagalog', () {
    final wrong = FirebaseAuthException(code: 'invalid-credential');
    expect(authErrorMessage(wrong), 'Incorrect email or password.');
    expect(authErrorMessage(wrong, 'tl'), 'Mali ang email o password.');
    expect(
      authErrorMessage(FirebaseAuthException(code: 'too-many-requests'), 'tl'),
      'Masyadong maraming subok. Maghintay sandali at subukan muli.',
    );
  });

  test('reset errors: no account, and too many tries', () {
    expect(
      resetPasswordErrorMessage(FirebaseAuthException(code: 'user-not-found')),
      'No Sow2Track account uses this email. Check the spelling.',
    );
    expect(
      resetPasswordErrorMessage(ApiException('Too many tries.', statusCode: 429), 'tl'),
      'Masyadong maraming subok. Maghintay ng isang minuto.',
    );
  });
}
