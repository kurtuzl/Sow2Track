import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';

import '../../core/app_colors.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/task.dart';
import '../../sow_condition/vaccination/vax_record_card.dart' show vaxCategoryStyle;
import '../../shared/widgets/pig_icons.dart';

// The pieces every task card is built from, so all cards read the same
// (same as Web's `TaskCardParts`):
//   title ······························ [status] ✎ 🗑
//   [kind] [🐷 sow] [who]          ← line 1
//   📅 when                         ← line 2
//   a short note (only if needed)   ← line 3
//   ─────────────────────────────
//   [main button]          link ›   ← footer (only if there's something to do)

/// A small rounded chip.
class CardChip extends StatelessWidget {
  const CardChip({
    super.key,
    required this.label,
    required this.foreground,
    required this.background,
    required this.border,
    this.icon,
    this.leading,
  });

  final String label;
  final LucideGlyph? icon;

  /// A custom leading picture (the sow head) instead of [icon].
  final Widget? leading;
  final Color foreground;
  final Color background;
  final Color border;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (leading != null) ...[leading!, const SizedBox(width: 4)]
          else if (icon != null) ...[LucideIcon(icon!, size: 12, color: foreground), const SizedBox(width: 4)],
          Flexible(
            child: Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: foreground)),
          ),
        ],
      ),
    );
  }
}

/// A task's kind chip — a care plan's task shows the plan's own kind
/// (Vaccine / Medication / Practice), like the plan itself. Same as Web.
KindChip kindChipOf(Task task) {
  final plan = task.vaccinationRecord;
  if (plan == null) return KindChip(category: task.category);
  final style = vaxCategoryStyle(plan.category);
  return KindChip(category: task.category, icon: style.glyph, labelKey: style.labelKey);
}

/// The kind of work (every card has one — General too).
class KindChip extends StatelessWidget {
  const KindChip({super.key, required this.category, this.icon, this.labelKey});

  final TaskCategory category;

  /// A plan's own icon / name (Vaccine / Medication / Practice).
  final LucideGlyph? icon;
  final String? labelKey;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(category);
    return CardChip(
      key: const Key('kindChip'),
      label: context.t(labelKey ?? cfg.labelKey),
      icon: icon ?? cfg.glyph,
      foreground: cfg.foreground,
      background: cfg.background,
      border: cfg.border,
    );
  }
}

/// The sow a task is for: soft leaf green with the sow head (pink is Care, the
/// greens are Expected Farrowing / Health Assessment).
class SowTag extends StatelessWidget {
  const SowTag({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return CardChip(
      key: const Key('sowTag'),
      label: label,
      leading: const PigIcon(PigIconKind.sow, size: 14, color: AppColors.green700),
      foreground: AppColors.green700,
      background: AppColors.green50,
      border: AppColors.green200,
    );
  }
}

enum CardStatus { overdue, dueToday, upcoming, completed, ended }

/// Overdue / Due Today / Done, beside the title (Upcoming: nothing).
class StatusPill extends StatelessWidget {
  const StatusPill({super.key, required this.status});

  final CardStatus status;

  @override
  Widget build(BuildContext context) {
    final (Color fg, Color bg, Color border, String key)? s = switch (status) {
      CardStatus.overdue => (AppColors.red700, AppColors.red50, AppColors.red200, 'overdue'),
      CardStatus.dueToday => (AppColors.amber700, AppColors.amber50, AppColors.amber200, 'filterDueToday'),
      CardStatus.completed => (AppColors.emerald700, AppColors.emerald50, AppColors.emerald200, 'filterCompleted'),
      CardStatus.ended => (AppColors.neutral600, AppColors.neutral100, AppColors.neutral200, 'vaxNotDoneCycleEnded'),
      CardStatus.upcoming => null,
    };
    if (s == null) return const SizedBox.shrink();
    return Container(
      key: const Key('statusPill'),
      margin: const EdgeInsets.only(top: 2, left: 4),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: s.$2,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: s.$3),
      ),
      child: Text(context.t(s.$4), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: s.$1)),
    );
  }
}

/// The bottom of a card: one main button on the left, a link on the right,
/// behind a thin line. Nothing to do → nothing shown.
class CardFooter extends StatelessWidget {
  const CardFooter({super.key, this.action, this.link});

  final Widget? action;
  final Widget? link;

  @override
  Widget build(BuildContext context) {
    if (action == null && link == null) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.only(top: 10),
      decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.neutral100))),
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 8,
        runSpacing: 6,
        children: [?action, ?link],
      ),
    );
  }
}

/// The main green button in the footer.
class FooterButton extends StatelessWidget {
  const FooterButton({super.key, required this.icon, required this.label, required this.onPressed});

  final LucideGlyph icon;
  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return FilledButton.icon(
      onPressed: onPressed,
      icon: LucideIcon(icon, size: 16),
      label: Text(label),
      style: FilledButton.styleFrom(
        backgroundColor: AppColors.emerald600,
        visualDensity: VisualDensity.compact,
        textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
      ),
    );
  }
}

/// "Open in … ›" on the right of the footer.
class FooterLink extends StatelessWidget {
  const FooterLink({super.key, required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(6),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.emerald700)),
            const LucideIcon(Lucide.chevronRight, size: 18, color: AppColors.emerald700),
          ],
        ),
      ),
    );
  }
}
