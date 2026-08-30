import 'package:flutter/material.dart';

import '../../core/app_colors.dart';

/// Placeholder brand mark — an emerald rounded square with a piggy-bank glyph.
/// Replace with the real `Sow2Track_(1)-1.png` once it is added to `assets/`
/// (the Figma Make file blocks asset export, so it is not in the repo yet).
class AppLogo extends StatelessWidget {
  const AppLogo({super.key, this.size = 96, this.borderRadius});

  final double size;
  final double? borderRadius;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: AppColors.emerald600,
        borderRadius: BorderRadius.circular(borderRadius ?? size * 0.22),
      ),
      alignment: Alignment.center,
      child: Icon(
        Icons.savings_outlined,
        color: AppColors.white,
        size: size * 0.55,
      ),
    );
  }
}
