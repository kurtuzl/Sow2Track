import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../state/auth_controller.dart';

/// Pre-auth language switcher (Login / Signup / Forgot Password). There is
/// no signed-in user yet on these screens, so [AuthController.setLanguage]
/// just updates the device-local preference — the same shared language
/// system, not a second one. A knob slides to the picked language; on the
/// green header ([onGreen]) the track is see-through and the knob white.
class LanguageToggle extends StatelessWidget {
  const LanguageToggle({super.key, this.onGreen = false});

  final bool onGreen;

  // On the green: the mockup's slim switch (10.5 text, 5 × 11 padding).
  double get _width => onGreen ? 36.0 : 40.0;
  double get _height => onGreen ? 23.0 : 28.0;

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthController>();
    final tl = auth.language == 'tl';
    Widget option(String code, String label) {
      final on = auth.language == code;
      return InkWell(
        onTap: () => auth.setLanguage(code),
        borderRadius: BorderRadius.circular(999),
        child: SizedBox(
          width: _width,
          height: _height,
          child: Center(
            child: AnimatedDefaultTextStyle(
              duration: const Duration(milliseconds: 250),
              style: TextStyle(
                fontSize: onGreen ? 10.5 : 11.5,
                fontWeight: FontWeight.w700,
                color: on
                    ? (onGreen ? AppColors.emerald700 : AppColors.white)
                    : (onGreen
                          ? Colors.white.withValues(alpha: 0.85)
                          : AppColors.neutral600),
              ),
              child: Text(label),
            ),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(
        color: onGreen
            ? Colors.white.withValues(alpha: 0.16)
            : AppColors.neutral100,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Stack(
        children: [
          AnimatedPositioned(
            duration: const Duration(milliseconds: 300),
            curve: const Cubic(0.2, 0.8, 0.2, 1),
            left: tl ? _width : 0,
            top: 0,
            width: _width,
            height: _height,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: onGreen ? AppColors.white : AppColors.emerald600,
                borderRadius: BorderRadius.circular(999),
                boxShadow: const [
                  BoxShadow(
                    color: Color(0x26000000),
                    blurRadius: 3,
                    offset: Offset(0, 1),
                  ),
                ],
              ),
            ),
          ),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [option('en', 'EN'), option('tl', 'TL')],
          ),
        ],
      ),
    );
  }
}
