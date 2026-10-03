import 'package:flutter/material.dart';

/// The official Sow2Track brand mark — `assets/Logo.png` (declared in
/// pubspec.yaml), clipped to the requested corner radius. Used everywhere
/// the app shows its logo (app bars, drawers, auth screens, About/Settings).
class AppLogo extends StatelessWidget {
  const AppLogo({super.key, this.size = 96, this.borderRadius});

  final double size;
  final double? borderRadius;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(borderRadius ?? size * 0.22),
      child: Image.asset(
        'assets/Logo.png',
        width: size,
        height: size,
        fit: BoxFit.cover,
      ),
    );
  }
}
