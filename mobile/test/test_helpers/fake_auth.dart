import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_core_platform_interface/test.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/services/auth_service.dart';
import 'package:mobile/services/user_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<String?> _noToken() async => null;

/// Never touches the real Firebase Auth SDK — used only so [AuthController]
/// has a language ("en") to serve `BuildContext.t()` lookups in widget
/// tests. The stream never emits, so the controller never leaves its
/// unauthenticated default state.
class _FakeAuthService extends AuthService {
  _FakeAuthService({required super.userApi});

  @override
  Stream<User?> authStateChanges() => const Stream.empty();
}

/// Mocks the Firebase platform channel so [Firebase.initializeApp] succeeds
/// with no real backend, and gives [SharedPreferences] an empty in-memory
/// store. Call once per test file, e.g. in `setUpAll`.
Future<void> setUpFirebaseAuthTestMocks() async {
  TestWidgetsFlutterBinding.ensureInitialized();
  setupFirebaseCoreMocks();
  SharedPreferences.setMockInitialValues({});
  await Firebase.initializeApp();
}

/// A fresh [AuthController] for wrapping widgets under test that call
/// `context.t()` / `context.tRead()` — those need a `Provider<AuthController>`
/// ancestor. Requires [setUpFirebaseAuthTestMocks] to have run first.
AuthController fakeAuthController() {
  final userApi = UserApi(ApiClient(tokenProvider: _noToken));
  return AuthController(_FakeAuthService(userApi: userApi), userApi);
}

/// Like [fakeAuthController], but signed in as a caretaker (account [uid]).
AuthController fakeCaretakerAuthController({String? uid}) {
  final userApi = UserApi(ApiClient(tokenProvider: _noToken));
  return _CaretakerAuthController(_FakeAuthService(userApi: userApi), userApi, uid);
}

class _CaretakerAuthController extends AuthController {
  _CaretakerAuthController(super.authService, super.userApi, this._uid);

  final String? _uid;

  @override
  bool get isCaretaker => true;

  @override
  String? get uid => _uid;
}

/// Like [fakeAuthController], but signed in as an Owner.
AuthController fakeOwnerAuthController() {
  final userApi = UserApi(ApiClient(tokenProvider: _noToken));
  return _OwnerAuthController(_FakeAuthService(userApi: userApi), userApi);
}

class _OwnerAuthController extends AuthController {
  _OwnerAuthController(super.authService, super.userApi);

  @override
  bool get isOwner => true;
}
