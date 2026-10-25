import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'farm_icon.dart';
import 'lucide_icons.dart';

/// Account role chosen on the Sign Up screen. Maps to the backend role
/// vocabulary (`Owner` / `Caretaker`) sent to `POST /api/users/profile`.
enum SignUpRole { owner, caretaker }

/// "Sign in as" / "I am a" — Owner | Caretaker on a soft grey track; a white
/// pill slides to the picked one (farm shed for Owner, person for Caretaker).
class RoleSelector extends StatelessWidget {
  const RoleSelector({
    super.key,
    required this.value,
    required this.onChanged,
    this.enabled = true,
    this.labelKey = 'authIAmA',
  });

  final SignUpRole value;
  final ValueChanged<SignUpRole> onChanged;
  final bool enabled;

  /// The line above the switch ('authSignInAs' on Sign in).
  final String labelKey;

  @override
  Widget build(BuildContext context) {
    final owner = value == SignUpRole.owner;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // The mockup's first label sits 12 below the card's top padding.
        const SizedBox(height: 12),
        Text(
          context.t(labelKey),
          style: const TextStyle(
            fontSize: 12,
            height: 1.25,
            fontWeight: FontWeight.w600,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 5),
        Container(
          height: 44,
          padding: const EdgeInsets.all(3),
          decoration: BoxDecoration(
            color: AppColors.neutral100,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Stack(
            children: [
              AnimatedAlign(
                duration: const Duration(milliseconds: 300),
                curve: const Cubic(0.2, 0.8, 0.2, 1),
                alignment: owner ? Alignment.centerLeft : Alignment.centerRight,
                child: FractionallySizedBox(
                  widthFactor: 0.5,
                  heightFactor: 1,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: AppColors.white,
                      borderRadius: BorderRadius.circular(10),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x1A000000),
                          blurRadius: 3,
                          offset: Offset(0, 1),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              Positioned.fill(
                child: Row(
                  children: [
                    _Option(
                      key: const Key('roleCard-owner'),
                      icon: farmGlyph,
                      label: context.t('authRoleOwner'),
                      selected: owner,
                      onTap: enabled ? () => onChanged(SignUpRole.owner) : null,
                    ),
                    _Option(
                      key: const Key('roleCard-caretaker'),
                      icon: Lucide.user,
                      label: context.t('authRoleCaretaker'),
                      selected: !owner,
                      onTap: enabled
                          ? () => onChanged(SignUpRole.caretaker)
                          : null,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _Option extends StatelessWidget {
  const _Option({
    super.key,
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final LucideGlyph icon;
  final String label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final color = selected ? AppColors.emerald700 : AppColors.neutral500;
    return Expanded(
      child: Semantics(
        inMutuallyExclusiveGroup: true,
        checked: selected,
        button: true,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(10),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              LucideIcon(icon, size: 15, color: color),
              const SizedBox(width: 6),
              Flexible(
                child: AnimatedDefaultTextStyle(
                  duration: const Duration(milliseconds: 200),
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: color,
                  ),
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
