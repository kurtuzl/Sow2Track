import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Create Task makes plain tasks only ("Feed the sows", "Clean pen 3"). The
/// other kinds are made where that work lives — this box points there (tap
/// to go), so the pages stay linked. Same as Web's TaskKindsGuide.
class TaskKindsGuide extends StatelessWidget {
  const TaskKindsGuide({super.key});

  static const _kinds = [
    ('taskKindVax', 'navCare', '/care'),
    ('taskKindHealth', 'healthPageTitle', '/sow-condition'),
    ('taskKindHeat', 'awaitingConfirmation', '/'),
    ('taskKindFarrowing', 'navHome', '/'),
  ];

  @override
  Widget build(BuildContext context) {
    final router = GoRouter.maybeOf(context);
    return Container(
      key: const Key('taskKindsGuide'),
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.blue50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.blue200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const LucideIcon(Lucide.info, size: 14, color: AppColors.blue800),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  context.t('taskKindsGuideTitle'),
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.blue900),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          for (final (what, where, route) in _kinds)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: InkWell(
                onTap: router == null
                    ? null
                    : () {
                        Navigator.of(context).pop();
                        router.go(route);
                      },
                child: Text.rich(
                  TextSpan(
                    style: const TextStyle(fontSize: 12, color: AppColors.blue900),
                    children: [
                      TextSpan(text: '${context.t(what)} → '),
                      TextSpan(
                        text: context.t(where),
                        style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.emerald700),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
