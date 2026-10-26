import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';
import 'phone_scale.dart';

/// Password input matching the Figma auth screens: a bordered `rounded-xl`
/// field with a trailing show/hide eye toggle, and an optional trailing widget
/// in the label row (used for Login's "Forgot Password?" link).
class PasswordField extends StatefulWidget {
  const PasswordField({
    super.key,
    required this.controller,
    this.label = 'Password',
    this.textInputAction,
    this.validator,
    this.onFieldSubmitted,
    this.enabled = true,
    this.labelTrailing,
    this.autofillHints,
    this.prefixIcon,
    this.errorText,
    this.hintText = '••••••••',
  });

  /// The grey text while empty (Create account: "At least 8 characters").
  final String hintText;

  /// Shown under the field in red, with a red border (e.g. a wrong password).
  final String? errorText;

  /// Icon inside the field, on the left (Sign in's lock icon).
  final LucideGlyph? prefixIcon;

  final TextEditingController controller;
  final String label;
  final TextInputAction? textInputAction;
  final String? Function(String?)? validator;
  final ValueChanged<String>? onFieldSubmitted;
  final bool enabled;
  final Widget? labelTrailing;
  final Iterable<String>? autofillHints;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _obscured = true;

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
            Expanded(child: Text(widget.label, style: labelStyle)),
            if (widget.labelTrailing != null) widget.labelTrailing!,
          ],
        ),
        SizedBox(height: auth ? 5 : 6),
        TextFormField(
          controller: widget.controller,
          obscureText: _obscured,
          enabled: widget.enabled,
          textInputAction: widget.textInputAction,
          validator: widget.validator,
          forceErrorText: widget.errorText,
          onFieldSubmitted: widget.onFieldSubmitted,
          autofillHints: widget.autofillHints,
          decoration: InputDecoration(
            hintText: widget.hintText,
            prefixIcon: widget.prefixIcon == null
                ? null
                : Padding(
                    padding: EdgeInsets.only(
                      left: auth ? 12 : 14,
                      right: auth ? 9 : 10,
                    ),
                    child: LucideIcon(widget.prefixIcon!, size: auth ? 15 : 18),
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
            suffixIcon: IconButton(
              onPressed: () => setState(() => _obscured = !_obscured),
              icon: LucideIcon(
                _obscured ? Lucide.eye : Lucide.eyeOff,
                size: auth ? 15 : 20,
                color: AppColors.neutral500,
              ),
              visualDensity: auth ? VisualDensity.compact : null,
              tooltip: _obscured ? 'Show password' : 'Hide password',
            ),
          ),
        ),
      ],
    );
  }
}
