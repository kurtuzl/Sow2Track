import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_recommendations.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/vaccination_record.dart';
import 'vax_record_card.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Pale phase-band tints — structural section dividers (same intent as Web's
/// `PHASE_BAND_STYLES`), mapped onto Mobile's palette.
const Map<String, ({Color bg, Color fg})> _phaseBand = {
  'before': (bg: AppColors.blue50, fg: AppColors.blue700),
  'farrowing': (bg: AppColors.amber50, fg: AppColors.amber700),
  'after': (bg: AppColors.teal50, fg: AppColors.teal700),
  'birth': (bg: AppColors.pink50, fg: AppColors.pink700),
  'early': (bg: AppColors.orange50, fg: AppColors.orange600),
  'mid': (bg: AppColors.blue50, fg: AppColors.blue700),
  'late': (bg: AppColors.emerald50, fg: AppColors.emerald700),
};

/// Horizontal space reserved for the rail (dot + connecting line) on the
/// left of every slot; records are indented past it so a slot (a date on
/// the rail) never reads like a record (a card hanging off it).
const double _railWidth = 28;

/// Slot top padding, and where a slot's dot box (14dp) starts — centred on
/// the slot title's first line.
const double _slotTop = 10;
const double _dotTop = _slotTop + 3;

/// Mobile adaptation of Web's `VaxTimeline`: the same fixed slots, phase
/// grouping, Today indicator, legend, and per-slot add — laid out as a
/// vertical rail (phase header → slot dot + date → its record cards) instead
/// of an 11-column horizontal grid, so nothing needs sideways scrolling on a
/// phone. Shows ONLY actual saved records; Recommended Schedule suggestions
/// live in their own section above it.
class VaxTimeline extends StatefulWidget {
  const VaxTimeline({
    super.key,
    required this.cols,
    required this.refDate,
    required this.records,
    required this.busyId,
    required this.onAddToCol,
    required this.onComplete,
    required this.onUndo,
    required this.onEdit,
    required this.onDelete,
    this.onAssign,
    this.assignBlockedReasonOf,
    this.onUnassign,
    this.readOnly = false,
    this.title,
    this.bare = false,
    this.awaitingFarrowing = false,
    this.awaitingKeys = const [],
    this.farrowedCycle = false,
    this.ended = false,
    this.onRecordDone,
    this.notNeededOf,
    this.noAddKeys = const [],
  });

  /// Flushing once she's bred again: shown "Not needed · already bred".
  final bool Function(VaccinationRecord)? notNeededOf;

  /// Slots that can't be added to (Flushing, once she's bred again).
  final List<String> noAddKeys;

  /// After Farrowing planned during gestation: no slot dates yet (they come
  /// from the actual farrowing day), no Today marker, and records can't be
  /// marked done until she farrows.
  final bool awaitingFarrowing;

  /// Only these slots wait for the actual farrowing day (e.g. Farrowing Day
  /// in the gestation timeline).
  final List<String> awaitingKeys;

  /// This cycle has farrowed: open before-farrowing records are "Missed".
  final bool farrowedCycle;

  /// View-only cycle that has ended: open plans show "Not done · cycle
  /// ended" with "Record as done".
  final bool ended;
  final ValueChanged<VaccinationRecord>? onRecordDone;

  final List<TimelineCol> cols;

  /// Overrides the default "Vaccination Timeline" title (e.g. the stage).
  final String? title;

  /// Drop the card's own border when nested inside another card.
  final bool bare;

  /// Farrowing date (expected/actual) for a sow timeline, or the litter's
  /// farrowing date for a piglet timeline.
  final String refDate;
  final List<VaccinationRecord> records;
  final String? busyId;

  /// Viewing a completed (history) cycle: hides every add but keeps actions
  /// on existing records, matching Web.
  final bool readOnly;

  /// Null: nothing can be planned here (a caretaker without Care Planning).
  final void Function(TimelineCol col, String scheduledDate)? onAddToCol;
  final ValueChanged<VaccinationRecord> onComplete;
  final ValueChanged<VaccinationRecord> onUndo;
  final ValueChanged<VaccinationRecord> onEdit;
  final ValueChanged<VaccinationRecord> onDelete;
  final ValueChanged<VaccinationRecord>? onAssign;

  /// Why a plan can't be assigned yet (shown on its card), or null.
  final String? Function(VaccinationRecord)? assignBlockedReasonOf;

  /// "Unassign" a plan's caretaker task (the plan stays).
  final ValueChanged<VaccinationRecord>? onUnassign;

  @override
  State<VaxTimeline> createState() => _VaxTimelineState();
}

class _VaxTimelineState extends State<VaxTimeline> {
  /// Marks the Today slot so "Go to Today" can bring it into view.
  final GlobalKey _todayKey = GlobalKey();

  /// Phone take on Web's Today auto-scroll: Web scrolls its own horizontal
  /// grid (never the page) to the Today column; here the timeline is part of
  /// the page's vertical scroll, so jumping is on demand instead of yanking
  /// the page away from the sow picker on open.
  void _goToToday() {
    final ctx = _todayKey.currentContext;
    if (ctx == null) return;
    Scrollable.ensureVisible(
      ctx,
      alignment: 0.3,
      duration: const Duration(milliseconds: 350),
      curve: Curves.easeOutCubic,
    );
  }

  @override
  Widget build(BuildContext context) {
    final cols = widget.cols;
    final refDate = widget.refDate;
    final records = widget.records;
    final busyId = widget.busyId;
    final readOnly = widget.readOnly;
    final today = todayString();
    bool awaits(String key) =>
        widget.awaitingFarrowing || widget.awaitingKeys.contains(key);
    // No "Today" marker on a slot whose date isn't known yet.
    final rawTodayKey = findTodayColKey(cols, refDate, today);
    final todayKey = rawTodayKey != null && !awaits(rawTodayKey)
        ? rawTodayKey
        : null;
    final byKey = <String, List<VaccinationRecord>>{};
    for (final r in records) {
      (byKey[r.timingKey ?? '__none__'] ??= []).add(r);
    }
    final groups = groupColsByPhase(cols);

    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: widget.bare
          ? const BoxDecoration(color: AppColors.white)
          : BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.neutral100),
            ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (!widget.bare || todayKey != null)
            _Header(
              title: widget.title,
              showTitle: !widget.bare,
              recordCount: records.length,
              onGoToToday: todayKey == null ? null : _goToToday,
              legend: !widget.bare,
            ),
          for (final group in groups) ...[
            if (groups.length > 1) _PhaseHeader(phase: group.phase),
            for (var i = 0; i < group.cols.length; i++)
              _Slot(
                key: group.cols[i].key == todayKey ? _todayKey : null,
                col: group.cols[i],
                date: vaxAddDays(refDate, group.cols[i].offsetDays),
                isToday: group.cols[i].key == todayKey,
                isPast:
                    !awaits(group.cols[i].key) &&
                    vaxDaysBetween(
                          today,
                          vaxAddDays(refDate, group.cols[i].offsetDays),
                        ) <
                        -3,
                isLast: i == group.cols.length - 1,
                railColor: _phaseBand[group.phase]!.fg.withValues(alpha: 0.25),
                records: byKey[group.cols[i].key] ?? const [],
                busyId: busyId,
                readOnly: readOnly,
                refDate: refDate,
                awaitingFarrowing: awaits(group.cols[i].key),
                farrowedCycle: widget.farrowedCycle,
                ended: widget.ended,
                notNeededOf: widget.notNeededOf,
                onRecordDone: widget.onRecordDone,
                onAdd:
                    widget.onAddToCol == null ||
                        widget.noAddKeys.contains(group.cols[i].key)
                    ? null
                    : () => widget.onAddToCol!(
                        group.cols[i],
                        awaits(group.cols[i].key)
                            ? ''
                            : vaxAddDays(refDate, group.cols[i].offsetDays),
                      ),
                onComplete: widget.onComplete,
                onUndo: widget.onUndo,
                onEdit: widget.onEdit,
                onDelete: widget.onDelete,
                onAssign: widget.onAssign,
                assignBlockedReasonOf: widget.assignBlockedReasonOf,
                onUnassign: widget.onUnassign,
              ),
          ],
          // At the bottom: the colour key (behind ⓘ) and the tap hint.
          if (widget.bare)
            _Header(
              showTitle: false,
              recordCount: records.length,
              onGoToToday: null,
            )
          else
            const SizedBox(height: 8),
        ],
      ),
    );
  }
}

/// Title + compact legend (same four entries as Web's) and, when today falls
/// inside one of the slots, a "Go to Today" shortcut.
class _Header extends StatefulWidget {
  const _Header({
    this.title,
    this.showTitle = true,
    required this.recordCount,
    required this.onGoToToday,
    this.legend = true,
  });

  /// False: only the title / Go to Today row (the legend is at the bottom).
  final bool legend;

  final String? title;

  /// False inside a titled section (it already names the stage): the title
  /// row then only keeps "Go to Today", if any.
  final bool showTitle;
  final int recordCount;

  /// Null when today isn't inside any slot (same visibility rule as Web's
  /// Today indicator — e.g. early gestation, before "4 Wks Before Farr.").
  final VoidCallback? onGoToToday;

  @override
  State<_Header> createState() => _HeaderState();
}

class _HeaderState extends State<_Header> {
  /// The colour key, opened from the small ⓘ — so it doesn't take a block
  /// above every timeline.
  bool _legend = false;

  @override
  Widget build(BuildContext context) {
    final title = widget.title;
    final showTitle = widget.showTitle;
    final recordCount = widget.recordCount;
    final onGoToToday = widget.onGoToToday;
    final legend = widget.legend;
    Widget swatch(Color fill, Color border, String label) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 10,
          height: 10,
          decoration: BoxDecoration(
            color: fill,
            borderRadius: BorderRadius.circular(3),
            border: Border.all(color: border, width: 1.5),
          ),
        ),
        const SizedBox(width: 5),
        Text(
          label,
          style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
        ),
      ],
    );

    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (showTitle || onGoToToday != null) ...[
            Row(
              children: [
                if (showTitle) ...[
                  const LucideIcon(
                    Lucide.calendarRange,
                    size: 18,
                    color: AppColors.emerald600,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      title ?? context.t('vaxTimelineTitle'),
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.neutral800,
                      ),
                    ),
                  ),
                ] else
                  const Spacer(),
                if (onGoToToday != null)
                  SizedBox(
                    height: 36,
                    child: TextButton.icon(
                      onPressed: onGoToToday,
                      icon: const LucideIcon(Lucide.locateFixed, size: 16),
                      label: Text(context.t('vaxGoToToday')),
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.emerald700,
                        backgroundColor: AppColors.emerald50,
                        padding: const EdgeInsets.symmetric(horizontal: 10),
                        shape: const StadiumBorder(),
                        textStyle: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 4),
          ],
          if (legend)
            Row(
              children: [
                InkWell(
                  key: const Key('vaxLegendToggle'),
                  borderRadius: BorderRadius.circular(8),
                  onTap: () => setState(() => _legend = !_legend),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const LucideIcon(
                          Lucide.info,
                          size: 14,
                          color: AppColors.neutral400,
                        ),
                        const SizedBox(width: 4),
                        Text(
                          context.t('vaxLegendLabel'),
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral500,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (recordCount > 0) ...[
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      context.t('vaxTapCardHint'),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.right,
                      style: const TextStyle(
                        fontSize: 11,
                        fontStyle: FontStyle.italic,
                        color: AppColors.neutral400,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          if (legend && _legend)
            Wrap(
              key: const Key('vaxLegend'),
              spacing: 12,
              runSpacing: 4,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                swatch(
                  AppColors.amber100,
                  AppColors.amber500,
                  context.t('vaxDueSoonStatus'),
                ),
                swatch(
                  AppColors.red100,
                  AppColors.red500,
                  context.t('vaxOverdueStatus'),
                ),
                swatch(
                  AppColors.emerald100,
                  AppColors.emerald500,
                  context.t('vaxCompletedStatus'),
                ),
                // Matches the Today slot's own look: tinted row + ringed dot.
                swatch(
                  AppColors.emerald50,
                  AppColors.emerald600,
                  context.t('vaxTodayLegendLabel'),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

class _PhaseHeader extends StatelessWidget {
  const _PhaseHeader({required this.phase});

  final String phase;

  @override
  Widget build(BuildContext context) {
    // A small coloured label, not a full-width band — fewer stripes.
    final band = _phaseBand[phase]!;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 2),
      child: Row(
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: band.fg, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(
            context.t(phaseLabelKeys[phase]!).toUpperCase(),
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.8,
              color: band.fg,
            ),
          ),
        ],
      ),
    );
  }
}

class _Slot extends StatelessWidget {
  const _Slot({
    super.key,
    required this.col,
    required this.date,
    required this.isToday,
    required this.isPast,
    required this.isLast,
    required this.railColor,
    required this.records,
    required this.busyId,
    required this.readOnly,
    required this.refDate,
    this.awaitingFarrowing = false,
    this.farrowedCycle = false,
    this.ended = false,
    this.notNeededOf,
    this.onRecordDone,
    required this.onAdd,
    required this.onComplete,
    required this.onUndo,
    required this.onEdit,
    required this.onDelete,
    this.onAssign,
    this.assignBlockedReasonOf,
    this.onUnassign,
  });

  final TimelineCol col;
  final String date;
  final bool isToday;
  final bool isPast;
  final bool isLast;
  final Color railColor;
  final List<VaccinationRecord> records;
  final String? busyId;
  final bool readOnly;

  /// The cycle's farrowing date — each card's Mark Done window is measured
  /// from it.
  final String refDate;
  final bool awaitingFarrowing;
  final bool farrowedCycle;

  /// View-only cycle that has ended: open plans show "Not done · cycle
  /// ended" with "Record as done".
  final bool ended;
  final bool Function(VaccinationRecord)? notNeededOf;
  final ValueChanged<VaccinationRecord>? onRecordDone;
  final VoidCallback? onAdd;
  final ValueChanged<VaccinationRecord> onComplete;
  final ValueChanged<VaccinationRecord> onUndo;
  final ValueChanged<VaccinationRecord> onEdit;
  final ValueChanged<VaccinationRecord> onDelete;
  final ValueChanged<VaccinationRecord>? onAssign;

  /// Why a plan can't be assigned yet (shown on its card), or null.
  final String? Function(VaccinationRecord)? assignBlockedReasonOf;
  final ValueChanged<VaccinationRecord>? onUnassign;

  @override
  Widget build(BuildContext context) {
    final titleColor = isToday
        ? AppColors.emerald700
        : isPast
        ? AppColors.neutral400
        : AppColors.neutral800;
    final dotColor = isToday
        ? AppColors.emerald500
        : records.isNotEmpty
        ? AppColors.neutral500
        : AppColors.neutral300;
    // Nothing planned here (and no expected farrowing day to show): one
    // thin line — its name, when, and + Add — so empty slots don't make a
    // long scroll.
    final thin =
        records.isEmpty &&
        !(awaitingFarrowing && col.offsetDays == 0) &&
        col.key != 'farrowing';
    final when = awaitingFarrowing
        ? col.offsetDays == 0
              ? context.t('vaxWhenSheFarrows')
              : context.t('vaxDateAfterFarrowing')
        : formatDate(date);

    return Container(
      color: isToday ? AppColors.emerald50 : null,
      child: Stack(
        children: [
          // Connecting line through the rail; stops at the last slot of a
          // phase so each phase reads as its own segment.
          Positioned(
            left: 16 + _railWidth / 2 - 1,
            top: 0,
            bottom: isLast ? null : 0,
            // Last slot of a phase: stop at its dot's centre.
            height: isLast ? _dotTop + 7 : null,
            child: Container(width: 2, color: railColor),
          ),
          Padding(
            padding: EdgeInsets.fromLTRB(16, _slotTop, 12, thin ? 4 : 10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: _railWidth,
                      height: 14,
                      margin: const EdgeInsets.only(top: _dotTop - _slotTop),
                      child: Center(
                        child: Container(
                          width: isToday ? 14 : 10,
                          height: isToday ? 14 : 10,
                          decoration: BoxDecoration(
                            color: isToday ? AppColors.white : dotColor,
                            shape: BoxShape.circle,
                            border: isToday
                                ? Border.all(color: dotColor, width: 3)
                                : null,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Padding(
                            key: thin ? Key('vaxSlotThin-${col.key}') : null,
                            padding: const EdgeInsets.only(top: 1),
                            child: Text.rich(
                              TextSpan(
                                children: [
                                  TextSpan(
                                    text: timelineWords(
                                      col.label,
                                      dateDisplayLanguage,
                                    ),
                                    style: TextStyle(
                                      fontWeight: FontWeight.w600,
                                      color: titleColor,
                                    ),
                                  ),
                                  if (col.subLabel.isNotEmpty)
                                    TextSpan(
                                      text:
                                          ' ${timelineWords(col.subLabel, dateDisplayLanguage)}',
                                    ),
                                  TextSpan(text: ' · $when'),
                                ],
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 13,
                                color: isToday
                                    ? AppColors.emerald700
                                    : AppColors.neutral500,
                              ),
                            ),
                          ),
                          if (awaitingFarrowing && col.offsetDays == 0)
                            Text(
                              vaxDaysBetween(date, todayString()) > 0
                                  ? context.t('vaxExpectedOverdueLabel', {
                                      'date': formatDate(date),
                                      'n': vaxDaysBetween(date, todayString()),
                                    })
                                  : context.t('vaxExpectedDateLabel', {
                                      'date': formatDate(date),
                                    }),
                              key: const Key('vaxExpectedFarrowing'),
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: AppColors.amber700,
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (isToday) ...[
                      const SizedBox(width: 6),
                      const _TodayBadge(),
                    ],
                    if (!readOnly && onAdd != null) ...[
                      const SizedBox(width: 8),
                      _AddChip(onTap: onAdd!, slotLabel: col.fullLabel),
                    ],
                  ],
                ),
                for (final r in records)
                  Padding(
                    padding: const EdgeInsets.only(
                      left: _railWidth + 8,
                      top: 8,
                    ),
                    child: VaxRecordCard(
                      showDate: false,
                      key: ValueKey(r.id),
                      record: r,
                      busy: busyId == r.id,
                      readOnly: readOnly,
                      awaitingFarrowing: awaitingFarrowing && !r.completed,
                      missed:
                          farrowedCycle &&
                          col.phase == 'before' &&
                          !r.completed,
                      ended: ended,
                      notNeeded: notNeededOf?.call(r) ?? false,
                      onRecordDone: onRecordDone == null
                          ? null
                          : () => onRecordDone!(r),
                      completableFrom: completableFromOf(
                        type: r.type,
                        timingKey: r.timingKey,
                        scheduledDate: r.scheduledDate,
                        refDate: refDate,
                        name: r.name,
                      ),
                      onComplete: () => onComplete(r),
                      onUndo: () => onUndo(r),
                      onEdit: () => onEdit(r),
                      onDelete: () => onDelete(r),
                      onAssign: onAssign == null ? null : () => onAssign!(r),
                      assignBlockedReason: assignBlockedReasonOf?.call(r),
                      onUnassign: onUnassign == null
                          ? null
                          : () => onUnassign!(r),
                    ),
                  ),
                // An empty Farrowing Day column: before she farrows, what
                // the Farrowing Result form will ask; after, that nothing
                // was given. A light note, not a card. Same as Web.
                if (col.key == 'farrowing' &&
                    records.isEmpty &&
                    !ended &&
                    awaitingFarrowing)
                  Container(
                    key: const Key('vaxFarrowingAsked'),
                    margin: const EdgeInsets.only(left: _railWidth + 8, top: 8),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppColors.neutral200),
                    ),
                    child: Text.rich(
                      TextSpan(
                        text: '${context.t('vaxFarrowingAskedNote')}\n',
                        children: [
                          TextSpan(
                            text: farrowingDaySuggestions(const [])
                                .map((s) => s.name)
                                .join(', '),
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral500,
                            ),
                          ),
                        ],
                      ),
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral400,
                      ),
                    ),
                  ),
                if (col.key == 'farrowing' &&
                    records.isEmpty &&
                    !ended &&
                    farrowedCycle)
                  Padding(
                    key: const Key('vaxFarrowingNothing'),
                    padding: const EdgeInsets.only(
                      left: _railWidth + 8,
                      top: 8,
                    ),
                    child: Text(
                      context.t('vaxFarrowingNothingGiven'),
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral400,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _TodayBadge extends StatelessWidget {
  const _TodayBadge();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(
        color: AppColors.emerald600,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        context.t('vaxTodayBadge'),
        style: const TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w700,
          color: AppColors.white,
        ),
      ),
    );
  }
}

/// Compact per-slot add — a small outlined chip at the end of the slot row
/// instead of a full-width button under every slot. Keeps a 40dp touch
/// target.
class _AddChip extends StatelessWidget {
  const _AddChip({required this.onTap, required this.slotLabel});

  final VoidCallback onTap;
  final String slotLabel;

  @override
  Widget build(BuildContext context) {
    // A small round "+" — the same on every row, so the eye goes to the
    // care, not the buttons. Says "Add · <slot>" to screen readers.
    return Semantics(
      button: true,
      label: '${context.t('vaxAddShort')} · $slotLabel',
      excludeSemantics: true,
      child: Tooltip(
        message: '${context.t('vaxAddShort')} · $slotLabel',
        child: Material(
          key: const Key('vaxAddChip'),
          color: AppColors.emerald50,
          shape: const CircleBorder(
            side: BorderSide(color: AppColors.emerald200),
          ),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: const SizedBox(
              width: 28,
              height: 28,
              child: Center(
                child: LucideIcon(
                  Lucide.plus,
                  size: 16,
                  color: AppColors.emerald700,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
