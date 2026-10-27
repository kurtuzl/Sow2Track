import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import 'motion.dart';

import '../auth/forgot_password_screen.dart';
import '../auth/login_screen.dart';
import '../auth/signup_screen.dart';
import '../calendar/calendar_screen.dart';
import '../caretakers/caretakers_screen.dart';
import '../home/home_screen.dart';
import '../models/notification.dart';
import '../models/sow.dart';
import '../sow/sow_details_screen.dart';
import '../sow/sow_management_screen.dart';
import '../settings/settings_screen.dart';
import '../sow_condition/sow_condition_screen.dart';
import '../state/auth_controller.dart';
import '../tasks/tasks_screen.dart';

const _authRoutes = {'/login', '/signup', '/forgot-password'};

/// Central route table. Redirects are driven by [AuthController.status]; the
/// splash for `AuthStatus.unknown` is handled one level up in `app.dart`.
///
/// Content screens live behind the drawer. Home, Sow Management, Calendar,
/// Tasks, Sow Condition, (Owner-only) Caretaker, and (Owner-only) Settings are
/// wired. Caretaker's own (accept-invite, caretaker-side dashboards) UI is a
/// separate, later, deferred phase — this route is the Owner-side management
/// screen only.
/// The Owner app's navigator — a tapped push pop-up opens the 🔔 list from it.
final ownerNavigatorKey = GlobalKey<NavigatorState>();

GoRouter createRouter(AuthController auth) {
  return GoRouter(
    navigatorKey: ownerNavigatorKey,
    initialLocation: '/',
    refreshListenable: auth,
    redirect: (context, state) {
      if (auth.status == AuthStatus.unknown) return null;

      final atAuthRoute = _authRoutes.contains(state.matchedLocation);
      if (auth.status == AuthStatus.unauthenticated) {
        return atAuthRoute ? null : '/login';
      }

      // Signed in, but a Login-time role check is still running — keep the user
      // on the auth screen so a wrong-role account never reaches Home.
      if (auth.pendingRoleCheck) return null;

      return atAuthRoute ? '/' : null;
    },
    routes: [
      // The login screens slide sideways between each other.
      GoRoute(path: '/login', pageBuilder: (_, state) => _authPage(state, const LoginScreen())),
      GoRoute(path: '/signup', pageBuilder: (_, state) => _authPage(state, const SignUpScreen())),
      GoRoute(
        path: '/forgot-password',
        pageBuilder: (_, state) => _authPage(state, const ForgotPasswordScreen()),
      ),
      GoRoute(
        path: '/',
        builder: (_, state) => HomeScreen(
          key: state.extra is GestationFocusLaunch ? ObjectKey(state.extra) : null,
          awaitingLaunch: state.extra is AwaitingNotificationLaunch ? state.extra as AwaitingNotificationLaunch : null,
          // From a Calendar card: just her, ← back to the Calendar.
          focusSowId: state.extra is GestationFocusLaunch ? (state.extra as GestationFocusLaunch).sowId : null,
        ),
      ),
      GoRoute(
        path: '/sow',
        builder: (_, _) => const SowManagementScreen(),
      ),
      GoRoute(
        path: '/sow/:id',
        builder: (context, state) => SowDetailsScreen(
          sowId: state.pathParameters['id']!,
          initialSow: state.extra is Sow ? state.extra as Sow : null,
          openArchive: state.extra is OpenArchiveLaunch,
          archiveReason: state.extra is OpenArchiveLaunch
              ? (state.extra as OpenArchiveLaunch).reason
              : null,
        ),
      ),
      GoRoute(path: '/calendar', builder: (_, _) => const CalendarScreen()),
      GoRoute(
        path: '/tasks',
        builder: (context, state) {
          final extra = state.extra;
          return TasksScreen(
            // A fresh screen per notification tap, so tapping one while
            // already on Tasks still focuses its task.
            key: extra is TaskNotificationLaunch || extra is CareNotificationLaunch || extra is CalendarTaskLaunch
                ? ObjectKey(extra)
                : null,
            initialOpenTaskId: extra is TaskNotificationLaunch
                ? extra.taskId
                : extra is CalendarTaskLaunch
                ? extra.taskId
                : null,
            openedFromNotification: extra is TaskNotificationLaunch || extra is CalendarTaskLaunch,
            // From a Calendar card: ← back to the Calendar.
            showBack: extra is CalendarTaskLaunch,
            initialOpenPlanId: extra is CareNotificationLaunch ? extra.planId : null,
            openedFromCareNotification: extra is CareNotificationLaunch,
          );
        },
      ),
      // Vaccination & Care — the vaccination, medication & practice planner
      // (its own menu item; it used to be a tab on Health).
      GoRoute(
        path: '/care',
        builder: (context, state) {
          final extra = state.extra;
          return extra is HealthVaccinationLaunch
              ? SowConditionScreen(
                  key: ObjectKey(extra),
                  care: true,
                  vaxSowId: extra.sowId,
                  vaxRecordId: extra.highlightRecordId,
                  vaxFocused: extra.focused,
                )
              : const SowConditionScreen(care: true);
        },
      ),
      GoRoute(
        path: '/sow-condition',
        builder: (context, state) {
          final extra = state.extra;
          // "Do Assessment" on a Health Assessment task.
          if (extra is HealthTaskLaunch) {
            return SowConditionScreen(
              key: ObjectKey(extra),
              focusSowId: extra.sowId,
              assessTaskId: extra.taskId,
            );
          }
          // "View all sows" from a one-sow view: the page, her card outlined.
          if (extra is HealthHighlightLaunch) {
            return SowConditionScreen(
              key: ObjectKey(extra),
              highlightSowId: extra.sowId,
            );
          }
          // An old link to the former Vaccination tab: its own page now.
          if (extra is HealthVaccinationLaunch) {
            return SowConditionScreen(key: ObjectKey(extra), care: true, vaxSowId: extra.sowId);
          }
          return extra is HealthNotificationLaunch
              ? SowConditionScreen(
                  key: ObjectKey(extra),
                  focusSowId: extra.sowId,
                  viewAssessmentId: extra.assessmentId,
                )
              : const SowConditionScreen();
        },
      ),
      GoRoute(
        path: '/caretaker',
        builder: (context, state) {
          final extra = state.extra;
          return extra is CaretakerNotificationLaunch
              ? CaretakersScreen(key: ObjectKey(extra), launch: extra)
              : const CaretakersScreen();
        },
      ),
      GoRoute(path: '/settings', builder: (_, _) => const SettingsScreen()),
    ],
  );
}

CustomTransitionPage<void> _authPage(GoRouterState state, Widget child) => CustomTransitionPage<void>(
      key: state.pageKey,
      transitionDuration: motionSlow,
      reverseTransitionDuration: motionSlow,
      transitionsBuilder: authSlideTransition,
      child: child,
    );
