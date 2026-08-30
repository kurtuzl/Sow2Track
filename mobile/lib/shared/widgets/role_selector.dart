import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/theme.dart';

/// Account role chosen on the Sign Up screen. Maps to the backend role
/// vocabulary (`Owner` / `Caretaker`) sent to `POST /api/users/profile`.
enum SignUpRole { owner, caretaker }

/// The Figma "I am a" segmented control: two `border-2` `rounded-xl` buttons,
/// the selected one emerald-filled.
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
    final labelStyle = Theme.of(context)
        .textTheme
        .bodyMedium
        ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('I am a', style: labelStyle),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: _RoleButton(
                label: 'Owner',
                selected: value == SignUpRole.owner,
                onTap: enabled ? () => onChanged(SignUpRole.owner) : null,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _RoleButton(
                label: 'Caretaker',
                selected: value == SignUpRole.caretaker,
                onTap: enabled ? () => onChanged(SignUpRole.caretaker) : null,
              ),
            ),
          ],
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
      color: selected ? AppColors.emerald50 : Colors.transparent,
      borderRadius: BorderRadius.circular(AppRadius.field),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.field),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AppRadius.field),
            border: Border.all(
              width: 2,
              color: selected ? AppColors.emerald600 : AppColors.neutral300,
            ),
          ),
          alignment: Alignment.center,
          child: Text(
            label,
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w500,
              color: selected ? AppColors.emerald700 : AppColors.neutral700,
            ),
          ),
        ),
      ),
    );
  }
}
