import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../core/assessment_rules.dart';
import '../../i18n/t.dart';
import '../../models/health_assessment.dart';
import 'package:provider/provider.dart';
import '../../state/auth_controller.dart';
import '../../services/my_home_api.dart';
import '../../services/health_assessment_api.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Shared building blocks for the Sow Condition sheets — Figma Make
/// `HealthAssessmentModal` / `AssessmentViewModal` / `AssessmentHistoryModal`
/// and the `SowDetails` per-cycle "Health Assessments" modal.

/// A pill showing the risk band — `text-xs px-2.5 py-1 rounded-full border`.
class RiskBadge extends StatelessWidget {
  const RiskBadge({super.key, required this.riskLevel});

  final String riskLevel;

  @override
  Widget build(BuildContext context) {
    final cfg = riskStyle(riskLevel);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: cfg.bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: cfg.border),
      ),
      child: Text(
        context.t(cfg.labelKey),
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: cfg.text,
        ),
      ),
    );
  }
}

/// The "Risk Indicators" block: one tinted row per indicator, or an emerald
/// "No risk indicators observed" row when the list is empty.
class RiskIndicators extends StatelessWidget {
  const RiskIndicators({
    super.key,
    required this.riskLevel,
    required this.indicators,
    this.compact = false,
  });

  final String riskLevel;
  final List<String> indicators;

  /// Chips inside one panel (View Assessment) instead of one row each.
  final bool compact;

  @override
  Widget build(BuildContext context) {
    if (indicators.isEmpty) {
      return _Row(
        icon: Lucide.circleCheck,
        color: AppColors.emerald700,
        iconColor: AppColors.emerald600,
        background: AppColors.emerald50,
        border: AppColors.emerald200,
        text: context.t('noRiskIndicatorsObserved'),
      );
    }
    final cfg = riskStyle(riskLevel);
    if (compact) {
      return Container(
        key: const Key('riskIndicatorChips'),
        width: double.infinity,
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: cfg.bg,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: cfg.border),
        ),
        child: Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final text in indicators)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: cfg.border),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    LucideIcon(cfg.icon, size: 13, color: cfg.text),
                    const SizedBox(width: 4),
                    Flexible(
                      child: Text(
                        text,
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: cfg.text),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < indicators.length; i++) ...[
          if (i != 0) const SizedBox(height: 8),
          _Row(
            icon: cfg.icon,
            color: cfg.text,
            iconColor: cfg.text,
            background: cfg.bg,
            border: cfg.border,
            text: indicators[i],
          ),
        ],
      ],
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({
    required this.icon,
    required this.color,
    required this.iconColor,
    required this.background,
    required this.border,
    required this.text,
  });

  final LucideGlyph icon;
  final Color color;
  final Color iconColor;
  final Color background;
  final Color border;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LucideIcon(icon, size: 16, color: iconColor),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: TextStyle(fontSize: 14, color: color),
            ),
          ),
        ],
      ),
    );
  }
}

/// Blue "Recommendation" card — `bg-blue-50 border border-blue-100 rounded-xl
/// p-4`, italic `text-blue-900`.
class RecommendationCard extends StatelessWidget {
  const RecommendationCard({super.key, required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.blue50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.blue200),
      ),
      child: Text(
        '"$text"',
        style: const TextStyle(
          fontSize: 14,
          height: 1.5,
          fontStyle: FontStyle.italic,
          color: AppColors.blue900,
        ),
      ),
    );
  }
}

/// A 2-column label/value grid of the six checklist answers — Figma
/// `SowDetails` per-cycle Health Assessments modal.
class ObservationGrid extends StatelessWidget {
  const ObservationGrid({super.key, required this.assessment});

  final HealthAssessment assessment;

  /// A v2 assessment: one cell per question of her stage (lists: "None"
  /// when nothing was ticked), plus the temperature when taken.
  List<Widget> _v2Cells(BuildContext context) {
    final a = assessment;
    final singles = <String, String?>{
      'appetite': a.appetite,
      'waterIntake': a.waterIntake,
      'activityLevel': a.activityLevel,
      'movement': a.movement,
      'bodyCondition': a.bodyCondition,
      'manure': a.manure,
      'behavior': a.behavior,
    };
    final lists = <String, List<String>>{
      'breathing': a.breathing,
      'bodySigns': a.bodySigns,
      'pregnancySigns': a.pregnancySigns,
      'udderSigns': a.udderSigns,
    };
    String labelOf(ChecklistQuestion q, String v) {
      for (final o in q.options) {
        if (o.value == v) return context.t(o.labelKey);
      }
      final earlier = earlierPregnancyOptionKeys[v];
      return earlier == null ? v : context.t(earlier);
    }

    final questions = checklistSectionsFor(a.stage).expand((s) => s.questions).toList();
    // Pregnancy signs recorded where the section isn't asked any more.
    final pregnancyNotAsked = !questions.any((q) => q.key == 'pregnancySigns') && a.pregnancySigns.isNotEmpty;
    final pregnancyQuestion = checklistSectionsFor('gestation').expand((s) => s.questions).firstWhere((q) => q.key == 'pregnancySigns');

    return [
      for (final q in questions)
        _cell(
          context.t(q.labelKey),
          q.multi
              ? ((lists[q.key] ?? const []).isEmpty
                  ? context.t('optNoneSeen')
                  : lists[q.key]!.map((v) => labelOf(q, v)).join(', '))
              : (singles[q.key] == null || singles[q.key]!.isEmpty ? '—' : labelOf(q, singles[q.key]!)),
        ),
      if (pregnancyNotAsked)
        _cell(context.t('qPregnancySigns'), a.pregnancySigns.map((v) => labelOf(pregnancyQuestion, v)).join(', ')),
      // Asked by the earlier checklist only — shown when answered.
      if (a.waterIntake != null)
        _cell(context.t('qWater'),
            context.t(const {'normal': 'optNormalV2', 'less': 'optDrinkingLess', 'unsure': 'optNotSure'}[a.waterIntake] ?? 'optNotSure')),
      if (a.breathing.isNotEmpty)
        _cell(context.t('qBreathingSigns'),
            a.breathing.map((v) => context.t(v == 'coughing' ? 'optCoughing' : 'optHeavyBreathing')).join(', ')),
      if (a.manure != null)
        _cell(
            context.t('qManure'),
            context.t(const {'normal': 'optNormalV2', 'hard': 'optManureHard', 'watery': 'optManureWatery', 'bloody': 'optManureBloody'}[a.manure] ??
                'optNormalV2')),
      if (a.temperatureC != null) _cell(context.t('secTemperature'), '${a.temperatureC} °C'),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final cells = assessment.isV2 ? _v2Cells(context) : <Widget>[
      _cell(context.t('qAppetite'),
          context.t(assessmentOptionLabelKey('appetite', assessment.appetite))),
      _cell(
          context.t('qActivityLevel'),
          context.t(assessmentOptionLabelKey(
              'activityLevel', assessment.activityLevel))),
      _cell(context.t('qMovement'),
          context.t(assessmentOptionLabelKey('movement', assessment.movement))),
      _cell(
          context.t('qPhysicalCondition'),
          context.t(assessmentOptionLabelKey(
              'physicalCondition', assessment.physicalCondition))),
      _cell(context.t('qBehavior'),
          context.t(assessmentOptionLabelKey('behavior', assessment.behavior))),
      _cell(
          context.t('qOtherSigns'),
          context.t(
              assessmentOptionLabelKey('otherSigns', assessment.otherSigns))),
    ];

    final rows = <Widget>[];
    for (var i = 0; i < cells.length; i += 2) {
      rows.add(Padding(
        padding: EdgeInsets.only(top: i == 0 ? 0 : 10),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: cells[i]),
            const SizedBox(width: 16),
            Expanded(
              child: i + 1 < cells.length
                  ? cells[i + 1]
                  : const SizedBox.shrink(),
            ),
          ],
        ),
      ));
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: rows,
    );
  }

  Widget _cell(String label, String value) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral800,
            ),
          ),
        ],
      );
}

/// An assessment's photos: the ones it has, or — when a list sent only the
/// count (photos are the heaviest part of an assessment) — loaded here, from
/// the Owner's or the caretaker's endpoint.
class LazyAssessmentPhotoGrid extends StatefulWidget {
  const LazyAssessmentPhotoGrid({super.key, required this.assessment, this.columns = 3});

  final HealthAssessment assessment;
  final int columns;

  @override
  State<LazyAssessmentPhotoGrid> createState() => _LazyAssessmentPhotoGridState();
}

class _LazyAssessmentPhotoGridState extends State<LazyAssessmentPhotoGrid> {
  List<String>? _loaded;

  @override
  void initState() {
    super.initState();
    final a = widget.assessment;
    if (a.photos.isEmpty && a.photoCount > 0) _load();
  }

  Future<void> _load() async {
    try {
      final auth = _maybe<AuthController>(context);
      final caretaker = auth != null && auth.isCaretaker;
      final photos = caretaker
          ? await _maybe<MyHomeApi>(context)?.myAssessmentPhotos(widget.assessment.id)
          : await _maybe<HealthAssessmentApi>(context)?.photos(widget.assessment.id);
      if (mounted) setState(() => _loaded = photos ?? const []);
    } catch (_) {
      if (mounted) setState(() => _loaded = const []);
    }
  }

  static T? _maybe<T>(BuildContext context) {
    try {
      return context.read<T>();
    } on ProviderNotFoundException {
      return null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final a = widget.assessment;
    final photos = a.photos.isNotEmpty ? a.photos : _loaded;
    if (photos == null) {
      return GridView.count(
        key: const Key('assessmentPhotosLoading'),
        crossAxisCount: widget.columns,
        mainAxisSpacing: 8,
        crossAxisSpacing: 8,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        children: [
          for (var i = 0; i < a.photoCount; i++)
            Container(
              decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(12)),
            ),
        ],
      );
    }
    return AssessmentPhotoGrid(photos: photos, columns: widget.columns);
  }
}

/// A grid of the assessment photos (base64 `data:image/...` URLs). Renders
/// nothing when there are no photos.
class AssessmentPhotoGrid extends StatelessWidget {
  const AssessmentPhotoGrid({
    super.key,
    required this.photos,
    this.columns = 3,
  });

  final List<String> photos;
  final int columns;

  @override
  Widget build(BuildContext context) {
    if (photos.isEmpty) return const SizedBox.shrink();
    return GridView.count(
      crossAxisCount: columns,
      mainAxisSpacing: 8,
      crossAxisSpacing: 8,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      children: [
        for (var i = 0; i < photos.length; i++)
          // Tap: big, in the photo viewer.
          GestureDetector(
            key: Key('assessmentPhoto-$i'),
            onTap: () => openAssessmentPhotoViewer(context, photos, i),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  border: Border.all(color: AppColors.neutral200),
                  borderRadius: BorderRadius.circular(12),
                  color: AppColors.neutral100,
                ),
                child: AssessmentPhoto(dataUrl: photos[i]),
              ),
            ),
          ),
      ],
    );
  }
}

/// A photo, big, on a dark background (same as Web): ✕ or the dark area
/// closes; swipe or ‹ › go between photos, with "1 of 3" under it.
Future<void> openAssessmentPhotoViewer(BuildContext context, List<String> photos, int start) {
  return showGeneralDialog<void>(
    context: context,
    barrierDismissible: true,
    barrierLabel: context.tRead('close'),
    barrierColor: const Color(0xEB0A0C0B),
    transitionDuration: const Duration(milliseconds: 180),
    pageBuilder: (_, _, _) => _PhotoViewer(photos: photos, start: start),
    transitionBuilder: (_, animation, _, child) => FadeTransition(opacity: animation, child: child),
  );
}

class _PhotoViewer extends StatefulWidget {
  const _PhotoViewer({required this.photos, required this.start});

  final List<String> photos;
  final int start;

  @override
  State<_PhotoViewer> createState() => _PhotoViewerState();
}

class _PhotoViewerState extends State<_PhotoViewer> {
  late final PageController _pages = PageController(initialPage: widget.start);
  late int _i = widget.start;

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  void _go(int i) => _pages.animateToPage(i, duration: const Duration(milliseconds: 250), curve: Curves.easeOutCubic);

  Widget _round(LucideGlyph icon, String label, VoidCallback? onTap, {double size = 44}) => Opacity(
        opacity: onTap == null ? 0.25 : 1,
        child: Material(
          color: const Color(0x26FFFFFF),
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: SizedBox(
              width: size,
              height: size,
              child: Center(child: LucideIcon(icon, size: 22, color: AppColors.white, semanticLabel: label)),
            ),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final total = widget.photos.length;
    return SafeArea(
      child: Material(
        key: const Key('photoViewer'),
        type: MaterialType.transparency,
        child: Stack(
          children: [
            // A tap beside the photo closes it.
            Positioned.fill(child: GestureDetector(onTap: () => Navigator.of(context).pop())),
            Column(
              children: [
                Expanded(
                  child: PageView.builder(
                    controller: _pages,
                    itemCount: total,
                    onPageChanged: (i) => setState(() => _i = i),
                    itemBuilder: (_, i) {
                      final bytes = decodeAssessmentPhoto(widget.photos[i]);
                      return Center(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 64),
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(12),
                            child: bytes == null
                                ? const LucideIcon(Lucide.imageOff, size: 48, color: AppColors.neutral400)
                                : InteractiveViewer(child: Image.memory(bytes, fit: BoxFit.contain)),
                          ),
                        ),
                      );
                    },
                  ),
                ),
                if (total > 1)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 20),
                    child: Text(
                      context.t('photoCountOf', {'n': _i + 1, 'total': total}),
                      key: const Key('photoViewerCount'),
                      style: const TextStyle(fontSize: 13, color: AppColors.neutral200),
                    ),
                  ),
              ],
            ),
            Positioned(
              top: 12,
              right: 12,
              child: _round(Lucide.x, context.t('close'), () => Navigator.of(context).pop(), size: 40),
            ),
            if (total > 1) ...[
              Positioned(
                left: 8,
                top: 0,
                bottom: 0,
                child: Center(
                  child: _round(Lucide.chevronLeft, context.t('photoPrevious'), _i == 0 ? null : () => _go(_i - 1)),
                ),
              ),
              Positioned(
                right: 8,
                top: 0,
                bottom: 0,
                child: Center(
                  child: _round(
                    Lucide.chevronRight,
                    context.t('photoNext'),
                    _i == total - 1 ? null : () => _go(_i + 1),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Decodes a `data:image/...;base64,...` URL to its bytes, or `null` if it is
/// not a base64 image data URL. Shared by every assessment photo view and the
/// capture field.
Uint8List? decodeAssessmentPhoto(String dataUrl) {
  final comma = dataUrl.indexOf(',');
  if (comma < 0 || !dataUrl.startsWith('data:image/')) return null;
  try {
    return base64Decode(dataUrl.substring(comma + 1));
  } catch (_) {
    return null;
  }
}

/// A square thumbnail for one photo data URL, with a broken-image fallback.
class AssessmentPhoto extends StatelessWidget {
  const AssessmentPhoto({super.key, required this.dataUrl});

  final String dataUrl;

  @override
  Widget build(BuildContext context) {
    final bytes = decodeAssessmentPhoto(dataUrl);
    if (bytes == null) {
      return const AspectRatio(
        aspectRatio: 1,
        child: LucideIcon(Lucide.imageOff, color: AppColors.neutral400),
      );
    }
    return AspectRatio(
      aspectRatio: 1,
      child: Image.memory(bytes, fit: BoxFit.cover),
    );
  }
}

/// A short section label — `text-sm font-semibold text-neutral-800`.
class AssessmentSectionLabel extends StatelessWidget {
  const AssessmentSectionLabel(this.text, {super.key, this.uppercase = false});

  final String text;
  final bool uppercase;

  @override
  Widget build(BuildContext context) {
    return Text(
      uppercase ? text.toUpperCase() : text,
      style: TextStyle(
        fontSize: uppercase ? 12 : 14,
        fontWeight: FontWeight.w600,
        letterSpacing: uppercase ? 0.5 : 0,
        color: uppercase ? AppColors.neutral500 : AppColors.neutral800,
      ),
    );
  }
}
