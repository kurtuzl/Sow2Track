import 'package:firebase_auth/firebase_auth.dart';

import '../models/user_profile.dart';
import 'user_api.dart';

/// Coordinates Firebase Authentication with the backend's register / profile
/// endpoints. Mirrors the Sow2Track web client's auth flow.
class AuthService {
  AuthService({
    FirebaseAuth? firebaseAuth,
    required this.userApi,
  }) : _auth = firebaseAuth ?? FirebaseAuth.instance;

  final FirebaseAuth _auth;
  final UserApi userApi;

  Stream<User?> authStateChanges() => _auth.authStateChanges();

  User? get currentUser => _auth.currentUser;

  /// Current Firebase ID token, or `null` when signed out. Used by `ApiClient`.
  Future<String?> idToken({bool forceRefresh = false}) async {
    final user = _auth.currentUser;
    if (user == null) return null;
    return user.getIdToken(forceRefresh);
  }

  Future<void> signIn({
    required String email,
    required String password,
  }) =>
      _auth.signInWithEmailAndPassword(email: email, password: password);

  /// 1) backend creates the Firebase user, 2) sign in, 3) backend writes the
  /// Firestore profile so role middleware can resolve the user.
  ///
  /// [farmName] is Owner-only and optional — forwarded to
  /// `UserApi.createProfile`, which is the only place that does anything
  /// with it.
  Future<void> register({
    required String email,
    required String password,
    required String displayName,
    String role = UserProfile.roleOwner,
    String? farmName,
    String? phone,
  }) async {
    await userApi.register(
      email: email,
      password: password,
      displayName: displayName,
    );
    await signIn(email: email, password: password);
    final uid = _auth.currentUser?.uid;
    if (uid != null) {
      await userApi.createProfile(
        uid: uid,
        email: email,
        displayName: displayName,
        role: role,
        farmName: farmName,
      );
      // Optional contact phone (best-effort: never blocks sign-up; it can
      // be added later in Account Settings).
      if (phone != null && phone.trim().isNotEmpty) {
        try {
          await userApi.updateContact(phone: phone.trim());
        } catch (_) {}
      }
    }
    // "Verify your email" — a typo is caught now, not when they're locked
    // out. Never blocks sign-up (a reminder shows until done).
    try {
      await _auth.currentUser?.sendEmailVerification();
    } catch (_) {}
  }

  Future<void> sendPasswordResetEmail(String email) =>
      _auth.sendPasswordResetEmail(email: email);

  Future<void> signOut() => _auth.signOut();

  /// Updates the display name in both Firebase Auth and the Firestore
  /// profile — the two currently-stored copies of it must stay in sync.
  Future<void> updateDisplayName(String displayName) async {
    final user = _auth.currentUser;
    if (user == null) {
      throw StateError('You must be signed in to do that.');
    }
    await user.updateDisplayName(displayName);
    await user.reload();
    await userApi.updateMe(displayName: displayName);
  }

  /// Reauthenticates with the current password, then sets the new one.
  /// Firebase requires a recent sign-in for sensitive changes like this.
  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    final user = _auth.currentUser;
    final email = user?.email;
    if (user == null || email == null) {
      throw StateError('You must be signed in to do that.');
    }
    final credential = EmailAuthProvider.credential(
      email: email,
      password: currentPassword,
    );
    await user.reauthenticateWithCredential(credential);
    await user.updatePassword(newPassword);
  }

  /// The password again (proves it's them), then a fresh token — the server
  /// only deletes an account signed in moments ago.
  Future<void> confirmPasswordForDelete(String password) async {
    final user = _auth.currentUser;
    final email = user?.email;
    if (user == null || email == null) {
      throw StateError('You must be signed in to do that.');
    }
    await user.reauthenticateWithCredential(
      EmailAuthProvider.credential(email: email, password: password),
    );
    await user.getIdToken(true);
  }

  /// Reauthenticates with the current password, then sends a verification
  /// link to [newEmail]. Does NOT change `currentUser.email` — Firebase only
  /// applies the new address once the user clicks that link.
  Future<void> updateEmail({
    required String currentPassword,
    required String newEmail,
  }) async {
    final user = _auth.currentUser;
    final email = user?.email;
    if (user == null || email == null) {
      throw StateError('You must be signed in to do that.');
    }
    final trimmed = newEmail.trim();
    if (trimmed.toLowerCase() == email.toLowerCase()) {
      throw ArgumentError('That is already your current email address.');
    }
    final credential = EmailAuthProvider.credential(
      email: email,
      password: currentPassword,
    );
    await user.reauthenticateWithCredential(credential);
    await user.verifyBeforeUpdateEmail(trimmed);
  }

  /// Re-fetches the Firebase Auth user record from Firebase's servers —
  /// picks up a `displayName` (or verified `email`) changed on another
  /// device/platform. Firebase mutates the same `User` instance in place, so
  /// callers should re-read `currentUser` after this rather than expecting a
  /// new object.
  Future<void> reloadCurrentUser() => _auth.currentUser?.reload() ??
      Future<void>.value();
}
