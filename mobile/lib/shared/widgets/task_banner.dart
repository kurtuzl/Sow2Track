import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'lucide_icons.dart';

/// The green "From your task" banner on top of the place a task is done
/// (Health check, heat check, Vaccination & Care): the task, when it's due,
/// what completes it, and — once done — "✓ Task done". "View all sows ›"
/// sits inside it, so a task screen has one header. Same look for every
/// task.
class TaskBanner extends StatelessWidget {
  const TaskBanner({
    super.key,
    required this.title,
    required this.when,
    required this.hint,
    this.extra,
    this.done = false,
    this.onTap,
    this.onViewAll,
    this.viewAllKey,
  });

  final String title;

  /// "Oct 15, 2026 · 8:00 AM".
  final String when;

  /// What completes it ("Recording a heat check completes this task.").
  final String hint;

  /// One more line, e.g. "Her 1st heat check comes first (Nov 3 – Nov 9)."
  final String? extra;

  /// The task is done — the banner says so instead.
  final bool done;
  final VoidCallback? onTap;

  /// "View all sows ›" — leave the one-sow view.
  final VoidCallback? onViewAll;
  final Key? viewAllKey;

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
          padding: const EdgeInsets.fromLTRB(12, 8, 6, 10),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // "📋 FROM YOUR TASK                 View all sows ›"
              Row(
                children: [
                  LucideIcon(
                    done ? Lucide.circleCheck : Lucide.clipboardCheck,
                    size: 14,
                    color: fg,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      context.t('taskFromYour').toUpperCase(),
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.6,
                        color: fg,
                      ),
                    ),
                  ),
                  if (onViewAll != null)
                    TextButton(
                      key: viewAllKey,
                      onPressed: onViewAll,
                      style: TextButton.styleFrom(
                        foregroundColor: fg,
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                        minimumSize: const Size(0, 28),
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        textStyle: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      child: Text('${context.t('careViewAllSows')} ›'),
                    )
                  else if (onTap != null)
                    const LucideIcon(Lucide.chevronRight, size: 18, color: fg),
                ],
              ),
              const SizedBox(height: 4),
              Padding(
                padding: const EdgeInsets.only(right: 6),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppColors.emerald900,
                      ),
                    ),
                    const SizedBox(height: 2),
                    if (done)
                      Text(
                        context.t('taskDoneBanner'),
                        key: const Key('taskBannerDone'),
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: fg,
                        ),
                      )
                    else ...[
                      Text(
                        '${context.t('healthTaskBannerDue', {'when': when})} · $hint',
                        style: const TextStyle(fontSize: 12, color: fg),
                      ),
                      if (extra != null) ...[
                        const SizedBox(height: 4),
                        Text(
                          extra!,
                          key: const Key('taskBannerExtra'),
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.amber700,
                          ),
                        ),
                      ],
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
