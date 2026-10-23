// EN/TL on the login screen = the app's language after that login (it's
// saved to the account). Opening the app while still signed in uses the
// account's language.

import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/models/user_profile.dart';
import 'package:mobile/services/auth_service.dart';
import 'package:mobile/services/user_api.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FakeUser extends Fake implements User {
  @override
  String get uid => 'u1';
  @override
  String? get email => 'juan@farm.com';
}

class _FakeUserApi extends UserApi {
  _FakeUserApi() : super(ApiClient(tokenProvider: _noToken));

  final List<String?> savedLanguages = [];
  int preferenceLoads = 0;

  @override
  Future<UserProfile> fetchMe() async => const UserProfile(
        uid: 'u1',
        email: 'juan@farm.com',
        displayName: 'Juan',
        role: UserProfile.roleOwner,
      );

  @override
  Future<UserPreferences> fetchPreferences() async {
    preferenceLoads++;
    return const UserPreferences(
      language: 'en',
      notificationSettings: NotificationPreferences.defaults,
    );
  }

  @override
  Future<void> updateMe({
    String? displayName,
    String? email,
    String? language,
    NotificationPreferences? notificationSettings,
  }) async {
    if (language != null) savedLanguages.add(language);
  }
}

class _FakeAuthService extends AuthService {
  _FakeAuthService({required super.userApi});

  final _users = StreamController<User?>.broadcast();
  User? _current;

  @override
  Stream<User?> authStateChanges() => _users.stream;

  @override
  User? get currentUser => _current;

  @override
  Future<void> signIn({required String email, required String password}) async {
    restore();
  }

  @override
  Future<void> signOut() async {
    _current = null;
    _users.add(null);
  }

  /// The app opens with a saved session (no login screen).
  void restore() {
    _current = _FakeUser();
    _users.add(_current);
  }
}

Future<void> _settle() => Future<void>.delayed(const Duration(milliseconds: 20));

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('TL picked on the login screen: the app stays Tagalog and the account is saved as TL', () async {
    final api = _FakeUserApi();
    final service = _FakeAuthService(userApi: api);
    final auth = AuthController(service, api);
    await _settle();

    await auth.setLanguage('tl'); // the EN/TL switch on the login screen
    await auth.signInWithRole(
      email: 'juan@farm.com',
      password: 'secret1',
      expectedRole: UserProfile.roleOwner,
    );
    await _settle();

    expect(auth.language, 'tl');
    expect(api.savedLanguages, contains('tl'));
    expect(api.preferenceLoads, 0);
  });

  test('an Owner account signed in as Caretaker: signed out, told in Tagalog to pick Owner', () async {
    final api = _FakeUserApi();
    final service = _FakeAuthService(userApi: api);
    final auth = AuthController(service, api);
    await _settle();
    await auth.setLanguage('tl');

    await auth.signInWithRole(
      email: 'juan@farm.com',
      password: 'secret1',
      expectedRole: UserProfile.roleCaretaker,
    );
    await _settle();

    expect(
      auth.roleError,
      'Naka-rehistro ang account na ito bilang May-ari. Piliin ang "May-ari" at mag-sign in ulit.',
    );
  });

  test('opening the app while signed in (no login screen): the account language is used', () async {
    final api = _FakeUserApi();
    final service = _FakeAuthService(userApi: api);
    final auth = AuthController(service, api);
    await _settle();
    await auth.setLanguage('tl');

    service.restore();
    await _settle();

    expect(auth.language, 'en');
    expect(api.preferenceLoads, 1);
  });
}
