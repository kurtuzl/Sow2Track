import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'farm_icon.dart';
import 'lucide_icons.dart';

/// Account role chosen on the Sign Up screen. Maps to the backend role
/// vocabulary (`Owner` / `Caretaker`) sent to `POST /api/users/profile`.
enum SignUpRole { owner, caretaker }

/// "Sign in as" / "I am a" — two role cards side by side (farm shed for
/// Owner, person for Caretaker). The picked card turns light green with a
/// green border and a check; the other stays white with an empty circle.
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

  /// The line above the cards ('authSignInAs' on Sign in).
  final String labelKey;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          context.t(labelKey),
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: AppColors.neutral700),
        ),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: _RoleCard(
                key: const Key('roleCard-owner'),
                icon: farmGlyph,
                label: context.t('authRoleOwner'),
                selected: value == SignUpRole.owner,
                onTap: enabled ? () => onChanged(SignUpRole.owner) : null,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _RoleCard(
                key: const Key('roleCard-caretaker'),
                icon: Lucide.user,
                label: context.t('authRoleCaretaker'),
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

class _RoleCard extends StatelessWidget {
  const _RoleCard({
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
    return Semantics(
      inMutuallyExclusiveGroup: true,
      checked: selected,
      button: true,
      child: Material(
        color: selected ? AppColors.emerald50 : AppColors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(
            color: selected ? AppColors.emerald600 : AppColors.neutral200,
            width: selected ? 1.5 : 1,
          ),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: SizedBox(
            height: 52,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Row(
                children: [
                  Container(
                    width: 30,
                    height: 30,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: selected ? AppColors.white : AppColors.neutral100,
                      borderRadius: BorderRadius.circular(9),
                    ),
                    child: LucideIcon(icon, size: 18, color: selected ? AppColors.emerald600 : AppColors.neutral600),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      label,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: selected ? AppColors.neutral900 : AppColors.neutral700,
                      ),
                    ),
                  ),
                  if (selected)
                    Container(
                      width: 18,
                      height: 18,
                      alignment: Alignment.center,
                      decoration: const BoxDecoration(color: AppColors.emerald600, shape: BoxShape.circle),
                      child: const LucideIcon(Lucide.check, size: 11, color: AppColors.white, strokeWidth: 3.5),
                    )
                  else
                    Container(
                      width: 18,
                      height: 18,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(color: AppColors.neutral300, width: 1.5),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
