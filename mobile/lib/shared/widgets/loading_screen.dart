import 'package:flutter/material.dart';

/// Shown while auth state is still resolving (`AuthStatus.unknown`).
class LoadingScreen extends StatelessWidget {
  const LoadingScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(child: CircularProgressIndicator()),
    );
  }
}
