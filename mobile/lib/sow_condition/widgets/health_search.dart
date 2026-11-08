import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../core/assessment_rules.dart';
import '../../i18n/t.dart';
import '../../i18n/translations.dart';
import '../../models/health_assessment.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Revision Matrix: "Include a search feature that will filter sows with
/// health issues." The search (tag / name / pen, or a sign of her last
/// check) and "Health issues" (only Attention + Monitoring). Same as Web.

/// Her latest check (null = never checked).
HealthAssessment? latestCheckOf(Iterable<HealthAssessment> all, String sowId) {
  final mine = [
    for (final a in all)
      if (a.sowId == sowId) a,
  ]..sort(HealthAssessment.newestFirst);
  return mine.isEmpty ? null : mine.first;
}

bool hasHealthIssue(HealthAssessment? a) =>
    a?.riskLevel == 'high' || a?.riskLevel == 'medium';

String? _codeOfEnglishLabel(String label) {
  final l = label.trim().toLowerCase();
  final en = kTranslations['en']!;
  for (final e in signLabelKeys.entries) {
    if ((en[e.value] ?? '').toLowerCase() == l) return e.key;
  }
  return null;
}

/// A sign's code for an older record that kept only the English label.
String? signCodeOfLabel(String label) => _codeOfEnglishLabel(label);

/// Her signs, each with the words the search looks in: the sign in the
/// app's language, in English, and its plain name ("appetite reduced") —
/// so "appetite", "eating" or "kinakain" all find her.
List<({String label, String words})> signsWithWords(
  BuildContext context,
  HealthAssessment a,
) {
  final en = kTranslations['en']!;
  String plain(String code) => code
      .replaceAll(RegExp(r'[._]'), ' ')
      .replaceAllMapped(RegExp(r'([a-z])([A-Z])'), (m) => '${m[1]} ${m[2]}');
  final codes = a.indicatorCodes.isNotEmpty
      ? a.indicatorCodes
      : [for (final l in a.riskIndicators) _codeOfEnglishLabel(l) ?? l];
  return [
    for (final code in codes)
      (
        label: signLabelKeys[code] != null
            ? context.t(signLabelKeys[code]!)
            : code,
        words:
            '${signLabelKeys[code] != null ? context.t(signLabelKeys[code]!) : code} '
                    '${signLabelKeys[code] != null ? (en[signLabelKeys[code]!] ?? '') : ''} ${plain(code)}'
                .toLowerCase(),
      ),
  ];
}

/// Does the search find her by a sign of her last check?
bool signsMatch(BuildContext context, HealthAssessment? a, String q) =>
    q.isNotEmpty &&
    a != null &&
    signsWithWords(context, a).any((s) => s.words.contains(q));

/// The search's typed word, for the cards below it (her signs: the found
/// one first, marked yellow).
class HealthSearchScope extends InheritedWidget {
  const HealthSearchScope({
    super.key,
    required this.query,
    required super.child,
  });

  /// Trimmed, lower case ('' = no search).
  final String query;

  static String queryOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<HealthSearchScope>()?.query ??
      '';

  @override
  bool updateShouldNotify(HealthSearchScope oldWidget) =>
      oldWidget.query != query;
}

/// [text] with every [q] marked yellow (as Web).
List<TextSpan> highlightSpans(String text, String q) {
  if (q.isEmpty) return [TextSpan(text: text)];
  final low = text.toLowerCase();
  final out = <TextSpan>[];
  var i = 0;
  for (var at = low.indexOf(q); at >= 0; at = low.indexOf(q, at + q.length)) {
    if (at > i) out.add(TextSpan(text: text.substring(i, at)));
    out.add(
      TextSpan(
        text: text.substring(at, at + q.length),
        style: const TextStyle(backgroundColor: Color(0xFFFEF08A)),
      ),
    );
    i = at + q.length;
  }
  if (i < text.length) out.add(TextSpan(text: text.substring(i)));
  return out;
}

/// "Health issues" — red when on; the number of sows with a problem.
class HealthIssuesChip extends StatelessWidget {
  const HealthIssuesChip({
    super.key,
    required this.on,
    required this.count,
    required this.onChanged,
  });

  final bool on;
  final int count;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: on,
      child: Material(
        color: on ? const Color(0xFFFEF2F2) : AppColors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(
            color: on ? const Color(0xFFFECACA) : const Color(0xFFD4D4D4),
          ),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          key: const Key('healthIssuesChip'),
          onTap: () => onChanged(!on),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const LucideIcon(
                  Lucide.triangleAlert,
                  size: 16,
                  color: Color(0xFFEF4444),
                ),
                const SizedBox(width: 6),
                Text(
                  context.t('healthIssuesChip'),
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: on ? const Color(0xFFB91C1C) : AppColors.neutral700,
                  ),
                ),
                const SizedBox(width: 6),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 7,
                    vertical: 1,
                  ),
                  decoration: BoxDecoration(
                    color: on ? const Color(0xFFFEE2E2) : AppColors.neutral100,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    '$count',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: on
                          ? const Color(0xFFB91C1C)
                          : AppColors.neutral600,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A search box with "Health issues" beside it, the same height.
class SearchWithHealthChip extends StatelessWidget {
  const SearchWithHealthChip({
    super.key,
    required this.field,
    required this.chip,
  });

  final Widget field;
  final Widget chip;

  @override
  Widget build(BuildContext context) {
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(child: field),
          const SizedBox(width: 8),
          chip,
        ],
      ),
    );
  }
}

/// The Health page's search box (the same one Sows & Boars has).
class HealthSearchField extends StatelessWidget {
  const HealthSearchField({
    super.key,
    required this.controller,
    required this.onChanged,
  });

  final TextEditingController controller;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return TextField(
      key: const Key('healthSearch'),
      controller: controller,
      onChanged: onChanged,
      textInputAction: TextInputAction.search,
      decoration: InputDecoration(
        hintText: context.t('searchAssignedSowPlaceholder'),
        prefixIcon: const Padding(
          padding: EdgeInsets.all(12),
          child: LucideIcon(
            Lucide.search,
            size: 18,
            color: AppColors.neutral400,
          ),
        ),
      ),
    );
  }
}

/// "2 sows with “appetite” in their last health check" / "No sow matches …".
class HealthSearchLine extends StatelessWidget {
  const HealthSearchLine({
    super.key,
    required this.found,
    required this.shown,
    required this.query,
  });

  final int found;
  final int shown;

  /// As typed (trimmed).
  final String query;

  @override
  Widget build(BuildContext context) {
    if (query.isEmpty || (found == 0 && shown > 0)) {
      return const SizedBox.shrink();
    }
    return Padding(
      padding: const EdgeInsets.only(top: 6, left: 4),
      child: Text(
        found > 0
            ? context.t(
                found == 1 ? 'healthSearchFoundOne' : 'healthSearchFound',
                {'n': found, 'w': query},
              )
            : context.t('healthSearchNone', {'w': query}),
        key: const Key('healthSearchLine'),
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w500,
          color: AppColors.neutral600,
        ),
      ),
    );
  }
}

/// Her health badge (Attention / Monitoring) — the same pill as on her
/// Health card — beside her name on Sows & Boars.
class HealthBadgePill extends StatelessWidget {
  const HealthBadgePill({super.key, required this.riskLevel});

  final String riskLevel;

  @override
  Widget build(BuildContext context) {
    final cfg = riskStyle(riskLevel);
    return Container(
      key: const Key('sowHealthBadge'),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: cfg.bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: cfg.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(color: cfg.dot, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(
            context.t(cfg.shortLabelKey),
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: cfg.text,
            ),
          ),
        ],
      ),
    );
  }
}
