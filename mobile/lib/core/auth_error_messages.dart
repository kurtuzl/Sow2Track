import 'package:firebase_auth/firebase_auth.dart';

import '../auth/login_help.dart';
import '../i18n/translations.dart';
import 'api_exception.dart';

/// [key] in [language] ('en' / 'tl'), falling back to English.
String _say(String language, String key, [Map<String, Object>? values]) {
  final template = kTranslations[language]?[key] ?? kTranslations['en']?[key] ?? key;
  return values == null ? template : formatTranslation(template, values);
}

/// Maps Firebase Auth / API errors to short, user-facing strings for the auth
/// screens' error banner, in the app's language.
String authErrorMessage(Object error, [String language = 'en']) {
  if (error is FirebaseAuthException) {
    switch (error.code) {
      case 'invalid-email':
        return _say(language, 'aeInvalidEmail');
      case 'user-disabled':
        return _say(language, 'aeDisabled', {'email': supportEmail});
      case 'user-not-found':
      case 'wrong-password':
      case 'invalid-credential':
        return _say(language, 'aeWrongCredential');
      case 'email-already-in-use':
        return _say(language, 'aeEmailInUse');
      case 'weak-password':
        return _say(language, 'aeWeakPassword');
      case 'too-many-requests':
        return _say(language, 'aeTooMany');
      case 'network-request-failed':
        return _say(language, 'aeNetwork');
      default:
        return error.message ?? _say(language, 'aeGeneric');
    }
  }
  if (error is ApiException) return error.message;
  return _say(language, 'aeGeneric');
}

/// The current password typed to confirm a change (password, email) was
/// wrong — no email was typed there, so "Incorrect email or password" would
/// mislead.
bool isWrongCurrentPassword(Object error) =>
    error is FirebaseAuthException &&
    (error.code == 'wrong-password' || error.code == 'invalid-credential');

/// Error text for the "Reset Password" screen, in the app's language. (An
/// email with no account is caught before sending — see
/// `UserApi.checkResetEmail`.)
String resetPasswordErrorMessage(Object error, [String language = 'en']) {
  if (error is FirebaseAuthException) {
    switch (error.code) {
      case 'invalid-email':
        return _say(language, 'aeInvalidEmail');
      case 'missing-email':
        return _say(language, 'enterYourEmail');
      case 'too-many-requests':
        return _say(language, 'aeTooMany');
      case 'network-request-failed':
        return _say(language, 'aeNetwork');
      case 'user-not-found':
        return _say(language, 'rcNotRegistered');
      default:
        return error.message ?? _say(language, 'aeResetFailed');
    }
  }
  if (error is ApiException) {
    return error.statusCode == 429 ? _say(language, 'rcTooMany') : error.message;
  }
  return _say(language, 'aeResetFailed');
}
