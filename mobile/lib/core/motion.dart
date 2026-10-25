import 'package:flutter/material.dart';

// The app's one calm motion style — the same as the login screens and the
// website (Web's `--auth-ease`, index.css): one easing, fast .15 s,
// medium .3 s, slow .45 s. With "Remove animations" on, only fades.

/// The easing every animation uses.
const calmEase = Cubic(0.2, 0.8, 0.2, 1);

const motionFast = Duration(milliseconds: 150);
const motionMedium = Duration(milliseconds: 300);
const motionSlow = Duration(milliseconds: 450);

/// A list's row [index] rises in this much later (Web's `.anim-list`): 30 ms
/// a row, at most 10 steps — later rows come with the 10th.
Duration listStep(int index) => Duration(milliseconds: 30 * (index < 9 ? index : 9));

/// Bottom sheets slide up slowly and leave quickly (like Web's windows).
const sheetAnimation = AnimationStyle(
  curve: calmEase,
  duration: motionSlow,
  reverseDuration: Duration(milliseconds: 220),
);

/// Dialogs pop in (like Web's windows).
const dialogAnimation = AnimationStyle(
  curve: calmEase,
  duration: motionMedium,
  reverseDuration: Duration(milliseconds: 180),
);

/// A new page fades in and rises a little (Web's `.anim-page`).
class CalmPageTransitionsBuilder extends PageTransitionsBuilder {
  const CalmPageTransitionsBuilder();

  @override
  Duration get transitionDuration => motionMedium;

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    final still = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    final t = CurvedAnimation(parent: animation, curve: calmEase, reverseCurve: calmEase.flipped);
    return FadeTransition(
      opacity: t,
      child: still
          ? child
          : SlideTransition(
              position: Tween(begin: const Offset(0, 0.02), end: Offset.zero).animate(t),
              child: child,
            ),
    );
  }
}

/// The login screens slide sideways, like the mockup: going forward, the new
/// screen slides in from the right while the old one drifts left and fades;
/// going back, the reverse. With "Remove animations" on, only fades.
Widget authSlideTransition(
  BuildContext context,
  Animation<double> animation,
  Animation<double> secondaryAnimation,
  Widget child,
) {
  final still = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
  if (still) return FadeTransition(opacity: animation, child: child);
  final enter = CurvedAnimation(parent: animation, curve: calmEase, reverseCurve: calmEase.flipped);
  final leave = CurvedAnimation(parent: secondaryAnimation, curve: calmEase, reverseCurve: calmEase.flipped);
  return SlideTransition(
    position: Tween(begin: const Offset(1, 0), end: Offset.zero).animate(enter),
    child: SlideTransition(
      position: Tween(begin: Offset.zero, end: const Offset(-0.3, 0)).animate(leave),
      child: FadeTransition(
        opacity: Tween<double>(begin: 1, end: 0).animate(leave),
        child: child,
      ),
    ),
  );
}

/// A pushed login screen (Account rules) that slides like the others.
class AuthSlideRoute<T> extends PageRouteBuilder<T> {
  AuthSlideRoute({required WidgetBuilder builder})
      : super(
          transitionDuration: motionSlow,
          reverseTransitionDuration: motionSlow,
          pageBuilder: (context, _, _) => builder(context),
          transitionsBuilder: authSlideTransition,
        );
}
