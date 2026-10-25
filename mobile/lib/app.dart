import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'caretakers/caretaker_root_screen.dart';
import 'core/live_refresh.dart';
import 'core/api_client.dart';
import 'core/route_observer.dart';
import 'core/router.dart';
import 'auth/team_account_screen.dart';
import 'auth/welcome_screens.dart';
import 'core/theme.dart';
import 'farms/farm_selection_screen.dart';
import 'services/auth_service.dart';
import 'services/boar_api.dart';
import 'services/breeding_api.dart';
import 'services/caretaker_api.dart';
import 'services/farm_api.dart';
import 'services/health_assessment_api.dart';
import 'services/my_caretaker_api.dart';
import 'services/my_home_api.dart';
import 'services/my_notification_api.dart';
import 'services/my_task_api.dart';
import 'services/notification_api.dart';
import 'services/pregnancy_check_api.dart';
import 'services/sow_api.dart';
import 'services/task_api.dart';
import 'services/user_api.dart';
import 'services/vaccination_record_api.dart';
import 'shared/widgets/loading_screen.dart';
import 'state/auth_controller.dart';
import 'state/boar_controller.dart';
import 'state/breeding_controller.dart';
import 'state/caretaker_controller.dart';
import 'state/caretaker_sows_controller.dart';
import 'state/farm_controller.dart';
import 'state/health_assessment_controller.dart';
import 'state/my_caretaker_controller.dart';
import 'state/my_home_controller.dart';
import 'state/my_notification_controller.dart';
import 'state/my_sow_condition_controller.dart';
import 'state/my_task_controller.dart';
import 'state/notification_controller.dart';
import 'state/pregnancy_check_controller.dart';
import 'state/sow_controller.dart';
import 'state/task_controller.dart';
import 'state/vaccination_controller.dart';
import 'services/push_service.dart';
import 'shared/widgets/verify_email_banner.dart';
import 'shared/widgets/session_transitions.dart';
import 'notifications/notification_center_sheet.dart' show openNotificationCenterSheet;
import 'caretakers/notifications/caretaker_notification_center_sheet.dart' show openCaretakerNotificationCenterSheet;

/// Composition root: wires services + state once, then renders the router.
class Sow2TrackApp extends StatefulWidget {
  const Sow2TrackApp({super.key});

  @override
  State<Sow2TrackApp> createState() => _Sow2TrackAppState();
}

class _Sow2TrackAppState extends State<Sow2TrackApp> with WidgetsBindingObserver {
  // The bell keeps itself up to date while the app is open: every half
  // minute, and whenever the app comes back to the screen — so a newly
  // assigned sow or task shows its red badge without opening the bell.
  static const _bellRefreshEvery = Duration(seconds: 30);
  Timer? _bellTimer;

  // The data on screen stays fresh too, because someone else may change the
  // farm meanwhile (the Owner on the website, a caretaker on their phone):
  // every minute while the app is open, when it comes back to the screen, and
  // when the bell brings something new. Quiet re-reads only — no spinners,
  // and a failure keeps what is on screen.
  static const _dataRefreshEvery = Duration(seconds: 60);
  static const _dataRefreshMinGap = Duration(seconds: 5);
  Timer? _dataTimer;
  bool _inForeground = true;
  DateTime _lastDataRefresh = DateTime.fromMillisecondsSinceEpoch(0);
  Set<String>? _seenNotificationIds;

  late final ApiClient _apiClient;
  late final AuthService _authService;
  late final AuthController _authController;
  late final UserApi _userApi;
  late final SowApi _sowApi;
  late final BoarApi _boarApi;
  late final BreedingApi _breedingApi;
  late final TaskApi _taskApi;
  late final CaretakerApi _caretakerApi;
  late final MyCaretakerApi _myCaretakerApi;
  late final MyHomeApi _myHomeApi;
  late final MyTaskApi _myTaskApi;
  late final HealthAssessmentApi _healthAssessmentApi;
  late final FarmApi _farmApi;
  late final NotificationApi _notificationApi;
  late final MyNotificationApi _myNotificationApi;
  late final VaccinationRecordApi _vaccinationRecordApi;
  late final BreedingController _breedingController;
  late final SowController _sowController;
  late final BoarController _boarController;
  late final TaskController _taskController;
  late final CaretakerController _caretakerController;
  late final MyCaretakerController _myCaretakerController;
  late final MyHomeController _myHomeController;
  late final CaretakerSowsController _caretakerSowsController;
  late final MySowConditionController _mySowConditionController;
  late final MyTaskController _myTaskController;
  late final MyNotificationController _myNotificationController;
  late final HealthAssessmentController _healthAssessmentController;
  late final FarmController _farmController;
  late final NotificationController _notificationController;
  late final VaccinationController _vaccinationController;
  late final MyVaccinationController _myVaccinationController;
  late final PregnancyCheckController _pregnancyCheckController;
  late final MyPregnancyCheckController _myPregnancyCheckController;
  GoRouter? _router;

  /// Push pop-ups on this phone; the caretaker app's navigator (a tapped
  /// pop-up opens the 🔔 list from it).
  late final PushService _push;
  final _caretakerNavigatorKey = GlobalKey<NavigatorState>();

  /// UID of the account the data controllers currently hold data for. Tracked so
  /// a change (sign-in as a different account, or sign-out) can flush that data.
  String? _dataOwnerUid;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _bellTimer = Timer.periodic(_bellRefreshEvery, (_) {
      if (_inForeground) _refreshBell();
    });
    _dataTimer = Timer.periodic(_dataRefreshEvery, (_) {
      if (!_inForeground) return;
      _refreshData();
      // The phone's own reminders (at most every 10 minutes).
      _push.planReminders();
    });

    // The ApiClient needs a token source (and a farm-id source); the AuthService
    // needs the UserApi -> break the cycles with late-bound references.
    late final AuthService authServiceRef;
    _apiClient = ApiClient(
      tokenProvider: () => authServiceRef.idToken(),
      farmIdProvider: () => _farmController.currentFarmId,
    );
    _userApi = UserApi(_apiClient);
    authServiceRef = AuthService(userApi: _userApi);

    _authService = authServiceRef;
    _authController = AuthController(_authService, _userApi);
    _sowApi = SowApi(_apiClient);
    _boarApi = BoarApi(_apiClient);
    _breedingApi = BreedingApi(_apiClient);
    _taskApi = TaskApi(_apiClient);
    _caretakerApi = CaretakerApi(_apiClient);
    _myCaretakerApi = MyCaretakerApi(_apiClient);
    _myHomeApi = MyHomeApi(_apiClient);
    _myTaskApi = MyTaskApi(_apiClient);
    _healthAssessmentApi = HealthAssessmentApi(_apiClient);
    _farmApi = FarmApi(_apiClient);
    _notificationApi = NotificationApi(_apiClient);
    _myNotificationApi = MyNotificationApi(_apiClient);
    _vaccinationRecordApi = VaccinationRecordApi(_apiClient);
    _sowController =
        SowController(sowApi: _sowApi, breedingApi: _breedingApi);
    _breedingController = BreedingController(
      sowApi: _sowApi,
      breedingApi: _breedingApi,
      // BreedingController.recordFarrowing() updates the sow's
      // previousGestationDays server-side, but only refreshes its own sow
      // cache — SowController (Sow Details, Edit Breeding) needs a nudge too.
      onFarrowingSynced: () => _sowController.load(silent: true),
    );
    _boarController =
        BoarController(boarApi: _boarApi, breedingApi: _breedingApi);
    _taskController = TaskController(taskApi: _taskApi, sowApi: _sowApi);
    _caretakerController = CaretakerController(caretakerApi: _caretakerApi);
    _myCaretakerController = MyCaretakerController(api: _myCaretakerApi);
    _myHomeController = MyHomeController(api: _myHomeApi);
    _caretakerSowsController = CaretakerSowsController(api: _myHomeApi);
    _mySowConditionController = MySowConditionController(api: _myHomeApi);
    _myTaskController = MyTaskController(api: _myTaskApi, myHomeApi: _myHomeApi);
    _myNotificationController = MyNotificationController(api: _myNotificationApi);
    _healthAssessmentController = HealthAssessmentController(
      assessmentApi: _healthAssessmentApi,
      breedingApi: _breedingApi,
      sowApi: _sowApi,
    );
    _farmController =
        FarmController(farmApi: _farmApi, onFarmChanged: _handleFarmChanged);
    _notificationController =
        NotificationController(notificationApi: _notificationApi);
    _vaccinationController = VaccinationController(api: _vaccinationRecordApi);
    _myVaccinationController =
        MyVaccinationController(api: VaccinationRecordApi.mine(_apiClient));
    Future<({bool on, int hour})> heatRemindersOn() async {
      final s = (await _userApi.fetchPreferences()).notificationSettings;
      return (on: s.heatCheckReminders, hour: s.heatCheckReminderHour);
    }
    _pregnancyCheckController = PregnancyCheckController(
      api: PregnancyCheckApi(_apiClient),
      loadRemindersOn: heatRemindersOn,
    );
    _myPregnancyCheckController = MyPregnancyCheckController(
      api: PregnancyCheckApi.mine(_apiClient),
      loadRemindersOn: heatRemindersOn,
    );

    // When the authenticated Firebase account changes (or signs out), drop the
    // herd / breeding data cached for the previous account so Mobile can never
    // show another account's records. Screens reload fresh on their next mount.
    _dataOwnerUid = _authController.user?.uid;
    if (_dataOwnerUid != null) {
      _farmController.load();
    }
    _authController.addListener(_handleAuthChange);
    _authController.addListener(_loadCaretakerBellOnce);
    _notificationController.addListener(_watchForNewNotifications);
    _myNotificationController.addListener(_watchForNewNotifications);

    _push = PushService(_apiClient)
      ..onReceived = () {
        _refreshBell();
        _refreshData();
      }
      ..onOpen = _openBellFromPush
      ..isCaretaker = (() => _authController.isCaretaker);
    // A changed reminder setting or language: plan the reminders again.
    _userApi.onPreferencesSaved = () => _push.planReminders(force: true);
    _authController.beforeSignOut = _push.stop;
    _authController.addListener(_startPushWhenSignedIn);
  }

  /// Signed in (and the role is known): this phone gets pop-ups.
  void _startPushWhenSignedIn() {
    final auth = _authController;
    if (auth.status == AuthStatus.authenticated && !auth.roleLoading) _push.start();
  }

  /// A tapped pop-up: this person's 🔔 list, fresh (the new one on top).
  /// A tapped pop-up from another of the Owner's farms switches to that farm
  /// first, so its 🔔 list (which holds it) opens.
  Future<void> _openBellFromPush(String? farmId) async {
    final current = _farmController.currentFarmId;
    if (farmId != null && current != null && farmId != current && !_authController.isCaretaker) {
      try {
        await _farmController.switchFarm(farmId);
      } catch (_) {
        // The farm is gone or archived — open this farm's bell instead.
      }
    }
    _refreshBell();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final caretaker = _authController.isCaretaker;
      final context = (caretaker ? _caretakerNavigatorKey : ownerNavigatorKey).currentState?.overlay?.context;
      if (context == null || !context.mounted) return;
      if (caretaker) {
        openCaretakerNotificationCenterSheet(context);
      } else {
        openNotificationCenterSheet(context);
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _inForeground = state == AppLifecycleState.resumed;
    if (_inForeground) {
      _refreshBell();
      _refreshData();
      _push.planReminders(force: true);
    }
  }

  /// Something new in the bell usually means someone changed the farm: the
  /// open screens re-read their data. (The first list after sign-in or a farm
  /// switch only sets the baseline.)
  void _watchForNewNotifications() {
    final auth = _authController;
    final list = auth.isCaretaker
        ? _myNotificationController.notifications
        : _notificationController.notifications;
    final ids = {for (final n in list) n.id};
    final seen = _seenNotificationIds;
    _seenNotificationIds = ids;
    if (seen != null && ids.any((id) => !seen.contains(id))) _refreshData();
  }

  /// Quietly re-reads the data this person has already opened (nothing they
  /// never looked at is fetched). Calls closer than a few seconds run once.
  void _refreshData() {
    final auth = _authController;
    if (auth.status != AuthStatus.authenticated || auth.roleLoading) return;
    final now = DateTime.now();
    if (now.difference(_lastDataRefresh) < _dataRefreshMinGap) return;
    _lastDataRefresh = now;
    // Screens with their own data (a sow's page) join in.
    LiveRefresh.ping();

    if (auth.isCaretaker) {
      _myCaretakerController.refreshSilently();
      if (_myHomeController.initialised) _myHomeController.load(silent: true);
      if (_myTaskController.initialised) _myTaskController.load(silent: true);
      if (_mySowConditionController.initialised) _mySowConditionController.load(silent: true);
      if (_myVaccinationController.initialised) _myVaccinationController.load(silent: true);
      if (_myPregnancyCheckController.initialised) _myPregnancyCheckController.ensureLoaded(force: true);
      return;
    }

    if (_farmController.currentFarmId == null) return;
    if (_sowController.initialised) _sowController.load(silent: true);
    if (_boarController.initialised) _boarController.load(silent: true);
    if (_breedingController.initialised) _breedingController.load(silent: true);
    if (_taskController.initialised) {
      _taskController.load(silent: true);
      _taskController.loadCaretakerManagement(silent: true);
    }
    if (_caretakerController.initialised) _caretakerController.load(silent: true);
    if (_healthAssessmentController.initialised) _healthAssessmentController.load(silent: true);
    if (_vaccinationController.initialised) _vaccinationController.load(silent: true);
    if (_pregnancyCheckController.initialised) _pregnancyCheckController.ensureLoaded(force: true);
  }

  /// Quietly reloads the signed-in person's bell (Owner: once a farm is
  /// selected; Caretaker: their own notifications).
  void _refreshBell() {
    final auth = _authController;
    if (auth.status != AuthStatus.authenticated || auth.roleLoading) return;
    if (auth.isCaretaker) {
      if (_myNotificationController.status != MyNotificationLoadStatus.loading) {
        _myNotificationController.load(silent: true);
      }
    } else if (_farmController.currentFarmId != null) {
      _notificationController.load(silent: true);
    }
  }

  /// A Caretaker's bell loads as soon as they're signed in (it used to wait
  /// until they opened it, so the badge never showed).
  void _loadCaretakerBellOnce() {
    final auth = _authController;
    if (auth.status == AuthStatus.authenticated &&
        !auth.roleLoading &&
        auth.isCaretaker &&
        !_myNotificationController.initialised &&
        _myNotificationController.status == MyNotificationLoadStatus.idle) {
      _myNotificationController.load(silent: true);
    }
  }

  void _handleAuthChange() {
    final uid = _authController.user?.uid;
    if (uid == _dataOwnerUid) return;
    _dataOwnerUid = uid;
    _seenNotificationIds = null;
    _farmController.reset();
    _sowController.reset();
    _boarController.reset();
    _breedingController.reset();
    _taskController.reset();
    _caretakerController.reset();
    _myCaretakerController.reset();
    _myHomeController.reset();
    _mySowConditionController.reset();
    _myTaskController.reset();
    _myNotificationController.reset();
    _healthAssessmentController.reset();
    _notificationController.reset();
    _vaccinationController.reset();
    _myVaccinationController.reset();
    _pregnancyCheckController.reset();
    _myPregnancyCheckController.reset();
    if (uid != null) {
      _farmController.load();
    }
  }

  // The active farm changed (initial load or a switch). Drop every farm-specific
  // cache, then immediately reload each dataset for the newly selected farm.
  // The reload matters because the Owner stays on the current screen after a
  // switch (approved behaviour) — that screen's State does not remount, so its
  // initState/`load()` never re-runs on its own. By now FarmController has
  // already updated `currentFarmId`, so these requests carry the new X-Farm-Id.
  void _handleFarmChanged() {
    _seenNotificationIds = null;
    _sowController.reset();
    _boarController.reset();
    _breedingController.reset();
    _taskController.reset();
    _caretakerController.reset();
    _healthAssessmentController.reset();
    _notificationController.reset();
    // Not eagerly reloaded: the Vaccination tab reloads itself whenever it
    // builds against an idle (just-reset) controller.
    _vaccinationController.reset();
    _pregnancyCheckController.reset();

    _sowController.load();
    _boarController.load();
    _breedingController.load();
    _taskController.load();
    _caretakerController.load();
    _healthAssessmentController.load();
    _notificationController.load();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _bellTimer?.cancel();
    _dataTimer?.cancel();
    _notificationController.removeListener(_watchForNewNotifications);
    _myNotificationController.removeListener(_watchForNewNotifications);
    _authController.removeListener(_loadCaretakerBellOnce);
    _authController.removeListener(_startPushWhenSignedIn);
    _authController.removeListener(_handleAuthChange);
    _farmController.dispose();
    _sowController.dispose();
    _boarController.dispose();
    _breedingController.dispose();
    _taskController.dispose();
    _caretakerController.dispose();
    _myCaretakerController.dispose();
    _myHomeController.dispose();
    _mySowConditionController.dispose();
    _myTaskController.dispose();
    _myNotificationController.dispose();
    _healthAssessmentController.dispose();
    _notificationController.dispose();
    _vaccinationController.dispose();
    _myVaccinationController.dispose();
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
        ChangeNotifierProvider<CaretakerController>.value(
          value: _caretakerController,
        ),
        ChangeNotifierProvider<MyCaretakerController>.value(
          value: _myCaretakerController,
        ),
        ChangeNotifierProvider<MyHomeController>.value(
          value: _myHomeController,
        ),
        ChangeNotifierProvider<CaretakerSowsController>.value(
          value: _caretakerSowsController,
        ),
        ChangeNotifierProvider<MySowConditionController>.value(
          value: _mySowConditionController,
        ),
        ChangeNotifierProvider<MyTaskController>.value(
          value: _myTaskController,
        ),
        ChangeNotifierProvider<MyNotificationController>.value(
          value: _myNotificationController,
        ),
        ChangeNotifierProvider<HealthAssessmentController>.value(
          value: _healthAssessmentController,
        ),
        ChangeNotifierProvider<FarmController>.value(value: _farmController),
        ChangeNotifierProvider<NotificationController>.value(
          value: _notificationController,
        ),
        ChangeNotifierProvider<VaccinationController>.value(
          value: _vaccinationController,
        ),
        ChangeNotifierProvider<MyVaccinationController>.value(
          value: _myVaccinationController,
        ),
        ChangeNotifierProvider<PregnancyCheckController>.value(
          value: _pregnancyCheckController,
        ),
        ChangeNotifierProvider<MyPregnancyCheckController>.value(
          value: _myPregnancyCheckController,
        ),
        Provider<AuthService>.value(value: _authService),
        Provider<UserApi>.value(value: _userApi),
        Provider<SowApi>.value(value: _sowApi),
        Provider<BoarApi>.value(value: _boarApi),
        Provider<BreedingApi>.value(value: _breedingApi),
        Provider<TaskApi>.value(value: _taskApi),
        Provider<CaretakerApi>.value(value: _caretakerApi),
        Provider<MyCaretakerApi>.value(value: _myCaretakerApi),
        Provider<MyHomeApi>.value(value: _myHomeApi),
        Provider<MyTaskApi>.value(value: _myTaskApi),
        Provider<MyNotificationApi>.value(value: _myNotificationApi),
        Provider<HealthAssessmentApi>.value(value: _healthAssessmentApi),
        Provider<FarmApi>.value(value: _farmApi),
        Provider<NotificationApi>.value(value: _notificationApi),
      ],
      // The launch and goodbye screens sit above every app shell below.
      child: Directionality(
        textDirection: TextDirection.ltr,
        child: Stack(
          fit: StackFit.expand,
          children: [
            Consumer2<AuthController, FarmController>(
              builder: (context, auth, farm, _) {
                // Also holds on the splash while the backend role check
                // (`roleLoading`) is still in flight after a raw Firebase sign-in —
                // otherwise a Caretaker could flash the Owner router for one frame
                // before `isCaretaker` becomes true.
                if (auth.status == AuthStatus.unknown ||
                    (auth.status == AuthStatus.authenticated && auth.roleLoading)) {
                  return MaterialApp(
                    debugShowCheckedModeBanner: false,
                    theme: theme,
                    home: const LoadingScreen(),
                  );
                }

                // Just signed up here: Verify email, then the Owner's "Your farm is
                // ready" — before the app itself.
                if (auth.status == AuthStatus.authenticated && auth.welcomePending && !auth.isAdmin) {
                  return MaterialApp(
                    debugShowCheckedModeBanner: false,
                    theme: theme,
                    home: FirstRunScreen(
                      isOwner: auth.isOwner,
                      onDone: (route) {
                        auth.finishWelcome();
                        if (route != null) {
                          WidgetsBinding.instance.addPostFrameCallback((_) => _router?.go(route));
                        }
                      },
                    ),
                  );
                }

                // Caretaker gets its own app shell — never the Owner's router/drawer.
                // Caretaker Home/Tasks/Sow Condition/Settings/Notifications are
                // later, deferred phases; this phase only covers the invitation
                // flow and a temporary landing placeholder (CaretakerRootScreen).
                if (auth.status == AuthStatus.authenticated && auth.isCaretaker) {
                  return MaterialApp(
                    debugShowCheckedModeBanner: false,
                    theme: theme,
                    navigatorKey: _caretakerNavigatorKey,
                    navigatorObservers: [caretakerRouteObserver],
                    builder: (context, child) => VerifyEmailGate(child: child ?? const SizedBox.shrink()),
                    home: const CaretakerRootScreen(),
                  );
                }

                // The Sow2Track team account: no farm app on the phone.
                if (auth.status == AuthStatus.authenticated && auth.isAdmin) {
                  return MaterialApp(
                    debugShowCheckedModeBanner: false,
                    theme: theme,
                    home: const TeamAccountScreen(),
                  );
                }

                // Owner has multiple farms but no valid current selection — mirror the
                // mobile Figma's FarmSelectionScreen gate.
                if (auth.status == AuthStatus.authenticated && farm.needsSelection) {
                  return MaterialApp(
                    debugShowCheckedModeBanner: false,
                    theme: theme,
                    home: const FarmSelectionScreen(),
                  );
                }

                final router = _router ??= createRouter(auth);
                return MaterialApp.router(
                  debugShowCheckedModeBanner: false,
                  theme: theme,
                  routerConfig: router,
                  builder: (context, child) => VerifyEmailGate(child: child ?? const SizedBox.shrink()),
                );
              },
            ),
            MediaQuery.fromView(view: View.of(context), child: const SessionTransitions()),
          ],
        ),
      ),
    );
  }
}
