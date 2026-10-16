import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'lucide_icons.dart';

/// The green "Task: …" banner on top of the place a task is done (Health
/// check, heat check): its title, when it's due, what completes it, and —
/// once done — "✓ Task done". Same look for every task, and as Web's.
class TaskBanner extends StatelessWidget {
  const TaskBanner({
    super.key,
    required this.title,
    required this.when,
    required this.hint,
    this.extra,
    this.done = false,
    this.onTap,
  });

  final String title;

  /// "Oct 15, 2026 · 8:00 AM".
  final String when;

  /// What completes it ("Recording a heat check completes this task.").
  final String hint;

  /// One more line, e.g. "You can record from Nov 1 (Day 18)."
  final String? extra;

  /// The task is done — the banner says so instead.
  final bool done;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    const fg = AppColors.emerald700;
    return Material(
      key: const Key('taskBanner'),
      color: AppColors.emerald50,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: AppColors.emerald100),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              LucideIcon(done ? Lucide.circleCheck : Lucide.clipboardCheck, size: 18, color: fg),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t('healthTaskBannerTitle', {'title': title}),
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: fg),
                    ),
                    const SizedBox(height: 2),
                    if (done)
                      Text(
                        context.t('taskDoneBanner'),
                        key: const Key('taskBannerDone'),
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg),
                      )
                    else ...[
                      Text(
                        context.t('healthTaskBannerDue', {'when': when}),
                        style: const TextStyle(fontSize: 12, color: fg),
                      ),
                      const SizedBox(height: 2),
                      Text(hint, style: const TextStyle(fontSize: 12, color: fg)),
                      if (extra != null) ...[
                        const SizedBox(height: 2),
                        Text(
                          extra!,
                          key: const Key('taskBannerExtra'),
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.amber700),
                        ),
                      ],
                    ],
                  ],
                ),
              ),
              if (onTap != null) const LucideIcon(Lucide.chevronRight, size: 20, color: fg),
            ],
          ),
        ),
      ),
    );
  }
}
