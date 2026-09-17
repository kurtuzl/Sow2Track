import '../core/api_client.dart';
import '../models/user_profile.dart';

/// Auth / profile endpoints that are neither sow- nor breeding-specific.
class UserApi {
  UserApi(this._client);

  final ApiClient _client;

  /// `GET /api/users/me` — the authenticated user's own Firestore profile
  /// (uid, email, displayName, role). Auth required, no role required.
  /// Throws `ApiException` (404) when the profile has not been created yet.
  Future<UserProfile> fetchMe() async {
    final data = await _client.get('/api/users/me') as Map<String, dynamic>;
    return UserProfile.fromJson(data['user'] as Map<String, dynamic>);
  }

  /// `POST /api/auth/register` — the backend creates the Firebase Auth user via
  /// the Admin SDK. No token required; the client signs in afterwards.
  Future<void> register({
    required String email,
    required String password,
    required String displayName,
  }) {
    return _client.post(
      '/api/auth/register',
      authenticated: false,
      body: {
        'email': email,
        'password': password,
        'displayName': displayName,
      },
    );
  }

  /// `POST /api/users/profile` — writes the Firestore `users/{uid}` doc so the
  /// backend role middleware can resolve the user. Requires a Bearer token.
  Future<void> createProfile({
    required String uid,
    required String email,
    required String displayName,
    required String role,
  }) {
    return _client.post(
      '/api/users/profile',
      body: {
        'uid': uid,
        'email': email,
        'displayName': displayName,
        'role': role,
      },
    );
  }

  /// `PATCH /api/users/me` — persists the Firestore side of a profile change.
  /// `displayName` — call alongside `AuthService.updateDisplayName`'s Firebase
  /// Auth update so both stay in sync. `email` — Firestore's copy is
  /// denormalised; Firebase Auth is the actual source of truth, and
  /// `verifyBeforeUpdateEmail` doesn't change it until the user clicks the
  /// verification link in their inbox, so this is called opportunistically on
  /// every load/login (see `AuthController._resolveProfile`) rather than
  /// right when the change is requested.
  Future<void> updateMe({String? displayName, String? email}) {
    return _client.patch('/api/users/me', body: {
      'displayName': ?displayName,
      'email': ?email,
    });
  }
}
