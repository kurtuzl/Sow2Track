import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';
import 'phone_scale.dart';

/// Labelled text field styled by `Sow2TrackTheme`. Matches the Figma auth
/// inputs: 14px medium label, 6px gap, `rounded-xl` bordered field.
class AppTextField extends StatelessWidget {
  const AppTextField({
    super.key,
    required this.label,
    this.controller,
    this.hintText,
    this.keyboardType,
    this.obscureText = false,
    this.textInputAction,
    this.validator,
    this.onFieldSubmitted,
    this.autofillHints,
    this.suffix,
    this.enabled = true,
    this.labelTrailing,
    this.prefixIcon,
    this.looksRight,
  });

  /// When the text looks right (e.g. a whole email), a small green check
  /// shows at the end of the field. Needs [controller].
  final bool Function(String text)? looksRight;

  /// Icon inside the field, on the left (Sign in's mail icon).
  final LucideGlyph? prefixIcon;

  final String label;
  final TextEditingController? controller;
  final String? hintText;
  final TextInputType? keyboardType;
  final bool obscureText;
  final TextInputAction? textInputAction;
  final String? Function(String?)? validator;
  final ValueChanged<String>? onFieldSubmitted;
  final Iterable<String>? autofillHints;
  final Widget? suffix;
  final bool enabled;

  /// Optional widget shown at the trailing edge of the label row (e.g. the
  /// "Forgot Password?" link on the Login screen).
  final Widget? labelTrailing;

  @override
  Widget build(BuildContext context) {
    // On the login screens: the mockup's 12 semibold label, 15 icons.
    final auth = AuthSizing.of(context);
    final labelStyle = Theme.of(context).textTheme.bodyMedium?.copyWith(
      fontSize: auth ? 12 : 14,
      height: auth ? 1.25 : null,
      fontWeight: auth ? FontWeight.w600 : FontWeight.w500,
      color: auth ? AppColors.neutral700 : null,
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(child: Text(label, style: labelStyle)),
            ?labelTrailing,
          ],
        ),
        SizedBox(height: auth ? 5 : 6),
        TextFormField(
          controller: controller,
          keyboardType: keyboardType,
          obscureText: obscureText,
          textInputAction: textInputAction,
          validator: validator,
          onFieldSubmitted: onFieldSubmitted,
          autofillHints: autofillHints,
          enabled: enabled,
          decoration: InputDecoration(
            hintText: hintText,
            suffixIcon:
                suffix ??
                (looksRight == null || controller == null
                    ? null
                    : ValueListenableBuilder<TextEditingValue>(
                        valueListenable: controller!,
                        builder: (context, value, _) {
                          final ok = looksRight!(value.text.trim());
                          // Centred in its slot, at its own size.
                          return Center(
                            widthFactor: 1,
                            heightFactor: 1,
                            child: AnimatedScale(
                              scale: ok ? 1 : 0.5,
                              duration: const Duration(milliseconds: 250),
                              curve: const Cubic(0.2, 0.8, 0.2, 1),
                              child: AnimatedOpacity(
                                opacity: ok ? 1 : 0,
                                duration: const Duration(milliseconds: 200),
                                child: LucideIcon(
                                  Lucide.check,
                                  size: auth ? 15 : 18,
                                  color: AppColors.emerald600,
                                  strokeWidth: 2.5,
                                ),
                              ),
                            ),
                          );
                        },
                      )),
            prefixIcon: prefixIcon == null
                ? null
                : Padding(
                    padding: EdgeInsets.only(
                      left: auth ? 12 : 14,
                      right: auth ? 9 : 10,
                    ),
                    child: LucideIcon(prefixIcon!, size: auth ? 15 : 18),
                  ),
            prefixIconConstraints: const BoxConstraints(
              minWidth: 0,
              minHeight: 0,
            ),
            // The icon turns green while typing, red on an error (like Web).
            prefixIconColor: WidgetStateColor.resolveWith(
              (states) => states.contains(WidgetState.error)
                  ? AppColors.red600
                  : states.contains(WidgetState.focused)
                  ? AppColors.emerald600
                  : AppColors.neutral400,
            ),
          ),
        ),
      ],
    );
  }
}
