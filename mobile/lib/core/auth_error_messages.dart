import 'package:firebase_auth/firebase_auth.dart';

import '../auth/login_help.dart';
import 'api_exception.dart';

/// Maps Firebase Auth / API errors to short, user-facing strings for the auth
/// screens' error banner.
String authErrorMessage(Object error) {
  if (error is FirebaseAuthException) {
    switch (error.code) {
      case 'invalid-email':
        return 'That email address is not valid.';
      case 'user-disabled':
        return 'This account is disabled. Contact the Sow2Track team at $supportEmail.';
      case 'user-not-found':
      case 'wrong-password':
      case 'invalid-credential':
        return 'Incorrect email or password.';
      case 'email-already-in-use':
        return 'An account already exists for that email.';
      case 'weak-password':
        return 'Please choose a stronger password (at least 6 characters).';
      case 'too-many-requests':
        return 'Too many attempts. Please try again later.';
      case 'network-request-failed':
        return 'Network error. Check your connection and try again.';
      default:
        return error.message ?? 'Authentication failed. Please try again.';
    }
  }
  if (error is ApiException) return error.message;
  return 'Something went wrong. Please try again.';
}

/// The current password typed to confirm a change (password, email) was
/// wrong — no email was typed there, so "Incorrect email or password" would
/// mislead.
bool isWrongCurrentPassword(Object error) =>
    error is FirebaseAuthException &&
    (error.code == 'wrong-password' || error.code == 'invalid-credential');

/// Error text for the "Reset Password" screen. `user-not-found` is deliberately
/// NOT handled here — the screen treats it as a silent success so the flow
/// stays enumeration-safe (matching the Figma "If an account exists…" copy).
String resetPasswordErrorMessage(Object error) {
  if (error is FirebaseAuthException) {
    switch (error.code) {
      case 'invalid-email':
        return 'That email address is not valid.';
      case 'missing-email':
        return 'Enter your email address.';
      case 'too-many-requests':
        return 'Too many attempts. Please wait a moment and try again.';
      case 'network-request-failed':
        return 'Network error. Check your connection and try again.';
      default:
        return error.message ??
            'Could not send the reset email. Please try again.';
    }
  }
  return 'Could not send the reset email. Please try again.';
}
