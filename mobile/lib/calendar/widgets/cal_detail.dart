import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';

/// The one layout every Calendar detail sheet uses (task, care plan, heat
/// check) — same order as Web's CalendarDetail, so they read the same:
///   sheet title — who (the sow, else the item)
///   what        — icon + "Category · name", in its category colour
///   strip       — when + its status
///   list        — label left, value right
///   buttons     — [secondary…] [main action] (main action last)
class CalDetail extends StatelessWidget {
  const CalDetail({
    super.key,
    required this.icon,
    required this.foreground,
    required this.background,
    required this.what,
    required this.when,
    this.status,
    this.notes = const [],
    this.rows = const [],
    this.actions = const [],
    this.footerNote,
    this.onOpenIn,
    this.openInPageKey,
  });

  final LucideGlyph icon;
  final Color foreground;
  final Color background;

  /// "Category · name".
  final String what;

  /// The date (or date range) it's for.
  final String when;
  final Widget? status;

  /// Short notes above the list (e.g. "view only").
  final List<Widget> notes;
  final List<Widget> rows;

  /// Buttons, left to right — the main action last.
  final List<Widget> actions;

  /// Why the main action can't be done yet — under the buttons.
  final String? footerNote;

  /// "Open in {page} →" under the facts: her page, just her; ← comes back.
  final VoidCallback? onOpenIn;
  final String? openInPageKey;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Container(
              width: 40,
              height: 40,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(12)),
              child: LucideIcon(icon, size: 20, color: foreground),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                what,
                key: const Key('calDetailWhat'),
                style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: foreground),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Container(
          key: const Key('calDetailWhen'),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(12)),
          child: Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 6,
            children: [
              Text(when, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.neutral900)),
              ?status,
            ],
          ),
        ),
        for (final n in notes) ...[const SizedBox(height: 12), n],
        if (rows.isNotEmpty) ...[
          const SizedBox(height: 12),
          Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.neutral100),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (var i = 0; i < rows.length; i++) ...[
                  if (i > 0) const Divider(height: 1, color: AppColors.neutral100),
                  rows[i],
                ],
              ],
            ),
          ),
        ],
        if (onOpenIn != null && openInPageKey != null) CalOpenInLink(pageKey: openInPageKey!, onTap: onOpenIn!),
        if (actions.isNotEmpty) ...[
          const SizedBox(height: 16),
          Row(
            children: [
              for (var i = 0; i < actions.length; i++) ...[
                if (i > 0) const SizedBox(width: 12),
                Expanded(child: actions[i]),
              ],
            ],
          ),
        ],
        if (footerNote != null) ...[
          const SizedBox(height: 8),
          Text(
            footerNote!,
            key: const Key('calDetailFooterNote'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ],
      ],
    );
  }
}

/// One fact: label left, value right.
class CalRow extends StatelessWidget {
  const CalRow({super.key, required this.label, required this.child});

  /// A plain value.
  CalRow.text({Key? key, required String label, required String value, Color? color})
      : this(key: key, label: label, child: CalValue(value, color: color));

  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 112,
            child: Text(label, style: const TextStyle(fontSize: 13, color: AppColors.neutral500)),
          ),
          Expanded(child: child),
        ],
      ),
    );
  }
}

class CalValue extends StatelessWidget {
  const CalValue(this.text, {super.key, this.color, this.bold = true});

  final String text;
  final Color? color;
  final bool bold;

  @override
  Widget build(BuildContext context) => Text(
        text,
        style: TextStyle(
          fontSize: 14,
          height: 1.35,
          fontWeight: bold ? FontWeight.w600 : FontWeight.w400,
          color: color ?? (bold ? AppColors.neutral900 : AppColors.neutral700),
        ),
      );
}

enum CalTone { done, overdue, soon, planned, info }

/// Status chip for the "when" strip — same tones as Web.
class CalStatusChip extends StatelessWidget {
  const CalStatusChip({super.key, required this.tone, required this.label, this.icon, this.labelKey});

  final CalTone tone;
  final String label;
  final LucideGlyph? icon;

  /// A key for the label (tests).
  final Key? labelKey;

  @override
  Widget build(BuildContext context) {
    final (Color bg, Color fg) = switch (tone) {
      CalTone.done => (AppColors.emerald100, AppColors.emerald700),
      CalTone.overdue => (AppColors.red100, AppColors.red700),
      CalTone.soon => (AppColors.amber100, AppColors.amber700),
      CalTone.planned => (AppColors.white, AppColors.neutral700),
      CalTone.info => (AppColors.blue100, AppColors.blue700),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: tone == CalTone.planned ? Border.all(color: AppColors.neutral200) : null,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[LucideIcon(icon!, size: 14, color: fg), const SizedBox(width: 5)],
          Flexible(
            child: Text(label, key: labelKey, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg)),
          ),
        ],
      ),
    );
  }
}

/// The three button looks, same everywhere.
ButtonStyle calSecondaryStyle() => OutlinedButton.styleFrom(
      foregroundColor: AppColors.neutral700,
      side: const BorderSide(color: AppColors.neutral300),
      minimumSize: const Size.fromHeight(48),
      textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
    );

ButtonStyle calPrimaryStyle() => ElevatedButton.styleFrom(
      backgroundColor: AppColors.emerald600,
      foregroundColor: AppColors.white,
      elevation: 0,
      minimumSize: const Size.fromHeight(48),
      textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
    );

ButtonStyle calUndoStyle() => ElevatedButton.styleFrom(
      backgroundColor: AppColors.amber50,
      foregroundColor: AppColors.amber700,
      elevation: 0,
      minimumSize: const Size.fromHeight(48),
      textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
    );

/// "Open in Breeding & Farrowing →" — her own page, just her (or the task);
/// ← (top-left) comes back to the Calendar. Same as Web's `OpenInLink`.
class CalOpenInLink extends StatelessWidget {
  const CalOpenInLink({super.key, required this.pageKey, required this.onTap});

  /// The page's name (a translation key, e.g. 'navHome').
  final String pageKey;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: TextButton.icon(
        key: const Key('calOpenIn'),
        onPressed: onTap,
        iconAlignment: IconAlignment.end,
        icon: const LucideIcon(Lucide.arrowRight, size: 16, color: AppColors.emerald700),
        label: Text(context.t('calOpenIn', {'page': context.t(pageKey)})),
        style: TextButton.styleFrom(
          foregroundColor: AppColors.emerald700,
          minimumSize: const Size(0, 40),
          padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
        ),
      ),
    );
  }
}
