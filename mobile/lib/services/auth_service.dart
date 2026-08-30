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
  Future<void> register({
    required String email,
    required String password,
    required String displayName,
    String role = UserProfile.roleOwner,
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
      );
    }
  }

  Future<void> sendPasswordResetEmail(String email) =>
      _auth.sendPasswordResetEmail(email: email);

  Future<void> signOut() => _auth.signOut();
}
