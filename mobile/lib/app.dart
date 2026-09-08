import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'core/api_client.dart';
import 'core/router.dart';
import 'core/theme.dart';
import 'services/auth_service.dart';
import 'services/boar_api.dart';
import 'services/breeding_api.dart';
import 'services/health_assessment_api.dart';
import 'services/sow_api.dart';
import 'services/task_api.dart';
import 'services/user_api.dart';
import 'shared/widgets/loading_screen.dart';
import 'state/auth_controller.dart';
import 'state/boar_controller.dart';
import 'state/breeding_controller.dart';
import 'state/health_assessment_controller.dart';
import 'state/sow_controller.dart';
import 'state/task_controller.dart';

/// Composition root: wires services + state once, then renders the router.
class Sow2TrackApp extends StatefulWidget {
  const Sow2TrackApp({super.key});

  @override
  State<Sow2TrackApp> createState() => _Sow2TrackAppState();
}

class _Sow2TrackAppState extends State<Sow2TrackApp> {
  late final ApiClient _apiClient;
  late final AuthService _authService;
  late final AuthController _authController;
  late final SowApi _sowApi;
  late final BoarApi _boarApi;
  late final BreedingApi _breedingApi;
  late final TaskApi _taskApi;
  late final HealthAssessmentApi _healthAssessmentApi;
  late final BreedingController _breedingController;
  late final SowController _sowController;
  late final BoarController _boarController;
  late final TaskController _taskController;
  late final HealthAssessmentController _healthAssessmentController;
  GoRouter? _router;

  /// UID of the account the data controllers currently hold data for. Tracked so
  /// a change (sign-in as a different account, or sign-out) can flush that data.
  String? _dataOwnerUid;

  @override
  void initState() {
    super.initState();

    // The ApiClient needs a token source and the AuthService needs the
    // UserApi -> break the cycle with a late-bound reference.
    late final AuthService authServiceRef;
    _apiClient = ApiClient(tokenProvider: () => authServiceRef.idToken());
    final userApi = UserApi(_apiClient);
    authServiceRef = AuthService(userApi: userApi);

    _authService = authServiceRef;
    _authController = AuthController(_authService, userApi);
    _sowApi = SowApi(_apiClient);
    _boarApi = BoarApi(_apiClient);
    _breedingApi = BreedingApi(_apiClient);
    _taskApi = TaskApi(_apiClient);
    _healthAssessmentApi = HealthAssessmentApi(_apiClient);
    _breedingController =
        BreedingController(sowApi: _sowApi, breedingApi: _breedingApi);
    _sowController =
        SowController(sowApi: _sowApi, breedingApi: _breedingApi);
    _boarController =
        BoarController(boarApi: _boarApi, breedingApi: _breedingApi);
    _taskController = TaskController(taskApi: _taskApi, sowApi: _sowApi);
    _healthAssessmentController = HealthAssessmentController(
      assessmentApi: _healthAssessmentApi,
      breedingApi: _breedingApi,
      sowApi: _sowApi,
    );

    // When the authenticated Firebase account changes (or signs out), drop the
    // herd / breeding data cached for the previous account so Mobile can never
    // show another account's records. Screens reload fresh on their next mount.
    _dataOwnerUid = _authController.user?.uid;
    _authController.addListener(_handleAuthChange);
  }

  void _handleAuthChange() {
    final uid = _authController.user?.uid;
    if (uid == _dataOwnerUid) return;
    _dataOwnerUid = uid;
    _sowController.reset();
    _boarController.reset();
    _breedingController.reset();
    _taskController.reset();
    _healthAssessmentController.reset();
  }

  @override
  void dispose() {
    _authController.removeListener(_handleAuthChange);
    _sowController.dispose();
    _boarController.dispose();
    _breedingController.dispose();
    _taskController.dispose();
    _healthAssessmentController.dispose();
    _authController.dispose();
    _apiClient.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Sow2TrackTheme.light();

    return MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: _authController),
        ChangeNotifierProvider<BreedingController>.value(
          value: _breedingController,
        ),
        ChangeNotifierProvider<SowController>.value(value: _sowController),
        ChangeNotifierProvider<BoarController>.value(value: _boarController),
        ChangeNotifierProvider<TaskController>.value(value: _taskController),
        ChangeNotifierProvider<HealthAssessmentController>.value(
          value: _healthAssessmentController,
        ),
        Provider<AuthService>.value(value: _authService),
        Provider<SowApi>.value(value: _sowApi),
        Provider<BoarApi>.value(value: _boarApi),
        Provider<BreedingApi>.value(value: _breedingApi),
        Provider<TaskApi>.value(value: _taskApi),
        Provider<HealthAssessmentApi>.value(value: _healthAssessmentApi),
      ],
      child: Consumer<AuthController>(
        builder: (context, auth, _) {
          if (auth.status == AuthStatus.unknown) {
            return MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: theme,
              home: const LoadingScreen(),
            );
          }

          final router = _router ??= createRouter(auth);
          return MaterialApp.router(
            debugShowCheckedModeBanner: false,
            theme: theme,
            routerConfig: router,
          );
        },
      ),
    );
  }
}
