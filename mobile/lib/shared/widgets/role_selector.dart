import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/theme.dart';

/// Account role chosen on the Sign Up screen. Maps to the backend role
/// vocabulary (`Owner` / `Caretaker`) sent to `POST /api/users/profile`.
enum SignUpRole { owner, caretaker }

/// "I am a" role picker — a single segmented pill (matching the same
/// filled-segment convention as [LanguageToggle] and the Owner Sow
/// Management status tabs) rather than two separately bordered buttons with
/// a gap between them. Reads as one cohesive control instead of two, and
/// keeps the selected state unambiguous via a solid emerald fill.
class RoleSelector extends StatelessWidget {
  const RoleSelector({
    super.key,
    required this.value,
    required this.onChanged,
    this.enabled = true,
  });

  final SignUpRole value;
  final ValueChanged<SignUpRole> onChanged;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final labelStyle = Theme.of(context).textTheme.bodyMedium?.copyWith(
          fontSize: 13,
          fontWeight: FontWeight.w600,
          color: AppColors.neutral600,
        );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('I am a', style: labelStyle),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            color: AppColors.neutral100,
            borderRadius: BorderRadius.circular(AppRadius.field),
          ),
          child: Row(
            children: [
              Expanded(
                child: _RoleButton(
                  label: 'Owner',
                  selected: value == SignUpRole.owner,
                  onTap: enabled ? () => onChanged(SignUpRole.owner) : null,
                ),
              ),
              const SizedBox(width: 4),
              Expanded(
                child: _RoleButton(
                  label: 'Caretaker',
                  selected: value == SignUpRole.caretaker,
                  onTap:
                      enabled ? () => onChanged(SignUpRole.caretaker) : null,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _RoleButton extends StatelessWidget {
  const _RoleButton({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.emerald600 : Colors.transparent,
      borderRadius: BorderRadius.circular(AppRadius.field - 4),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.field - 4),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 11),
          alignment: Alignment.center,
          child: Text(
            label,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: selected ? AppColors.white : AppColors.neutral600,
            ),
          ),
        ),
      ),
    );
  }
}
