import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'session_transitions.dart';

/// Shown while auth state is still resolving (`AuthStatus.unknown`) — the
/// same green and logo as the launch screen above it, with a small spinner.
class LoadingScreen extends StatelessWidget {
  const LoadingScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: DecoratedBox(
          decoration: const BoxDecoration(gradient: launchGreen),
          child: Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const LogoDisc(size: 96),
                const SizedBox(height: 24),
                const SizedBox.square(
                  dimension: 22,
                  child: CircularProgressIndicator(
                    strokeWidth: 2.5,
                    color: Colors.white,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
