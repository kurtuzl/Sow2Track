import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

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
  });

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
    final labelStyle = Theme.of(context)
        .textTheme
        .bodyMedium
        ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(child: Text(widget.label, style: labelStyle)),
            if (widget.labelTrailing != null) widget.labelTrailing!,
          ],
        ),
        const SizedBox(height: 6),
        TextFormField(
          controller: widget.controller,
          obscureText: _obscured,
          enabled: widget.enabled,
          textInputAction: widget.textInputAction,
          validator: widget.validator,
          onFieldSubmitted: widget.onFieldSubmitted,
          autofillHints: widget.autofillHints,
          decoration: InputDecoration(
            hintText: '••••••••',
            prefixIcon: widget.prefixIcon == null
                ? null
                : Padding(
                    padding: const EdgeInsets.only(left: 14, right: 10),
                    child: LucideIcon(widget.prefixIcon!, size: 18, color: AppColors.neutral400),
                  ),
            prefixIconConstraints: const BoxConstraints(minWidth: 0, minHeight: 0),
            suffixIcon: IconButton(
              onPressed: () => setState(() => _obscured = !_obscured),
              icon: LucideIcon(
                _obscured
                    ? Lucide.eye
                    : Lucide.eyeOff,
                size: 20,
                color: AppColors.neutral500,
              ),
              tooltip: _obscured ? 'Show password' : 'Hide password',
            ),
          ),
        ),
      ],
    );
  }
}
