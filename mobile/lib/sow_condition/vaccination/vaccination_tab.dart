import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../core/vaccination_recommendations.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/snack.dart';
import '../../state/vaccination_controller.dart';
import 'add_edit_vax_record_sheet.dart';
import 'recommended_schedule_sheet.dart';
import 'vax_record_card.dart';
import 'vax_timeline.dart';

/// "Vaccination, Medication, & Practice" tab on the Owner's Sow Condition
/// screen — Mobile port of Web's `VaccinationTab`, using the same backend
/// records, timeline slots, recommendations, and record actions. [sows] and
/// [breedings] come from the screen's own HealthAssessmentController load.
///
/// Same information architecture as Web: sow picker + Sows/Piglets toggle,
/// Recommended Health Schedule banner, Gestation History cycle pills, a
/// Gestation Summary (or Litter Info) panel, and the timeline. A sow with no
/// breeding cycle gets a flat scheduled-date list instead of a timeline.
class VaccinationTab extends StatefulWidget {
  const VaccinationTab({
    super.key,
    required this.sows,
    required this.breedings,
  });

  final List<Sow> sows;
  final List<Breeding> breedings;

  @override
  State<VaccinationTab> createState() => _VaccinationTabState();
}

class _VaccinationTabState extends State<VaccinationTab> {
  String _selectedSowId = '';
  bool _pigletView = false;

  /// `'current'` or a completed breeding's id.
  String _cycleId = 'current';
  bool _applying = false;

  List<Sow> get _activeSows {
    final list = [for (final s in widget.sows) if (!s.archived) s];
    list.sort((a, b) => a.tagId.compareTo(b.tagId));
    return list;
  }

  /// Sows "In Gestation" — an unfinished breeding with a confirmed pregnancy,
  /// the same rule as Web (and Web's Sow Details badge). Only these sows can
  /// get NEW sow-type records; existing records stay fully actionable, and
  /// the Piglets view (a farrowed litter) is never restricted by this.
  Set<String> get _inGestationSowIds => {
        for (final b in widget.breedings)
          if (!b.completed && b.isConfirmed) b.sowId,
      };

  @override
  void initState() {
    super.initState();
    _selectedSowId = _initialSowId();
    _resetForSow();
    // Same as Web: records are re-fetched every time the tab opens (a
    // Caretaker may have completed some since), silently when a cached list
    // can stay on screen meanwhile.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final vax = context.read<VaccinationController>();
      vax.load(silent: vax.initialised);
    });
  }

  @override
  void didUpdateWidget(VaccinationTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    // After a farm switch (or the selected sow being archived) the old pick
    // may no longer exist — fall back to a fresh default.
    if (!_activeSows.any((s) => s.id == _selectedSowId)) {
      _selectedSowId = _initialSowId();
      _resetForSow();
    } else if (!identical(widget.breedings, oldWidget.breedings)) {
      // Breedings reloaded (e.g. a farrowing was just recorded) — re-pick the
      // view and cycle like Web's effect on [selectedSowId, breedings], so a
      // just-completed "current" cycle doesn't leave an empty view behind.
      _resetForSow();
    }
  }

  /// Prefers a sow with an active (not completed) cycle, so the tab doesn't
  /// open on a read-only history cycle — same as Web.
  String _initialSowId() {
    final activeIds = {
      for (final b in widget.breedings)
        if (!b.completed) b.sowId,
    };
    final sows = _activeSows;
    for (final s in sows) {
      if (activeIds.contains(s.id)) return s.id;
    }
    return sows.isEmpty ? '' : sows.first.id;
  }

  List<Breeding> get _sowBreedings {
    final list = [
      for (final b in widget.breedings)
        if (b.sowId == _selectedSowId) b,
    ];
    list.sort((a, b) => a.breedingDate.compareTo(b.breedingDate));
    return list;
  }

  /// Sows view, on the active cycle if there is one, else the most recent.
  void _resetForSow() {
    _pigletView = false;
    final sb = _sowBreedings;
    final hasCurrent = sb.any((b) => !b.completed);
    _cycleId = hasCurrent ? 'current' : (sb.isEmpty ? 'current' : sb.last.id);
  }

  // ---- actions ----

  Future<void> _run(
    Future<void> Function() action,
    String successKey,
    String failureKey,
  ) async {
    try {
      await action();
      if (mounted) showSnack(context, context.tRead(successKey));
    } catch (error) {
      if (!mounted) return;
      final message = describeError(error);
      showSnack(
        context,
        message.isEmpty ? context.tRead(failureKey) : message,
        isError: true,
      );
    }
  }

  void _complete(VaccinationRecord r) => _run(
        () => context.read<VaccinationController>().complete(r),
        'recordMarkedDone',
        'couldNotUpdateRecordGeneric',
      );

  void _undo(VaccinationRecord r) => _run(
        () => context.read<VaccinationController>().undo(r),
        'recordUndone',
        'couldNotUpdateRecordGeneric',
      );

  Future<void> _delete(VaccinationRecord r) async {
    final ok = await showConfirmDialog(
      context,
      icon: Icons.delete_rounded,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('deleteRecordConfirmTitle'),
      message: context.tRead('deleteRecordConfirmMessage'),
      confirmLabel: context.tRead('delete'),
      confirmColor: AppColors.red600,
    );
    if (!ok || !mounted) return;
    await _run(
      () => context.read<VaccinationController>().delete(r.id),
      'recordDeleted',
      'couldNotDeleteRecordGeneric',
    );
  }

  @override
  Widget build(BuildContext context) {
    final vax = context.watch<VaccinationController>();

    // A reset (account or farm change) leaves the controller idle while this
    // tab stays mounted — reload on our own rather than showing stale data.
    if (vax.status == VaxLoadStatus.idle) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && vax.status == VaxLoadStatus.idle) vax.load();
      });
    }

    if (!vax.initialised) {
      if (vax.status == VaxLoadStatus.error) {
        return _StatusBox(
          message: vax.error ?? context.t('couldNotLoadVaxRecords'),
          onRetry: vax.load,
        );
      }
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 48),
        child: Column(
          children: [
            const CircularProgressIndicator(),
            const SizedBox(height: 12),
            Text(
              context.t('loadingVaxRecords'),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
          ],
        ),
      );
    }

    final activeSows = _activeSows;
    if (activeSows.isEmpty) {
      return _EmptyCard(
        icon: Icons.vaccines_rounded,
        title: context.t('noSowRecordsVaxTitle'),
        message: context.t('noSowRecordsVaxMessage'),
      );
    }

    final today = todayString();
    final records = vax.records;
    final sowBreedings = _sowBreedings;
    Breeding? currentBreeding;
    for (final b in sowBreedings) {
      if (!b.completed) {
        currentBreeding = b;
        break;
      }
    }
    final completedDesc = [
      for (final b in sowBreedings)
        if (b.completed && (b.farrowingDate ?? '').isNotEmpty) b,
    ]..sort((a, b) => b.breedingDate.compareTo(a.breedingDate));
    final cycleNumbers = {
      for (var i = 0; i < sowBreedings.length; i++) sowBreedings[i].id: i + 1,
    };
    final mostRecentFarrowing = mostRecentFarrowingOf(sowBreedings);
    final pigletAvailable = canUsePigletView(mostRecentFarrowing);
    final pigletView = _pigletView && pigletAvailable;
    final hasAnyCycle = sowBreedings.isNotEmpty;

    Breeding? viewingBreeding = currentBreeding;
    if (_cycleId != 'current') {
      for (final b in sowBreedings) {
        if (b.id == _cycleId) viewingBreeding = b;
      }
    }
    final isHistory =
        _cycleId != 'current' || (viewingBreeding?.completed ?? false);
    final String? anchor = viewingBreeding == null
        ? null
        : viewingBreeding.completed &&
                (viewingBreeding.farrowingDate ?? '').isNotEmpty
            ? viewingBreeding.farrowingDate
            : viewingBreeding.expectedFarrowingDate;

    Sow? selectedSow;
    for (final s in activeSows) {
      if (s.id == _selectedSowId) selectedSow = s;
    }

    final sowRecords = !hasAnyCycle
        ? [
            for (final r in records)
              if (r.sowId == _selectedSowId &&
                  r.type == VaccinationRecord.typeSow &&
                  r.breedingId == null)
                r,
          ]
        : viewingBreeding == null
            ? <VaccinationRecord>[]
            : [
                for (final r in records)
                  if (r.breedingId == viewingBreeding.id &&
                      r.type == VaccinationRecord.typeSow)
                    r,
              ];
    final pigletRecords = mostRecentFarrowing == null
        ? <VaccinationRecord>[]
        : [
            for (final r in records)
              if (r.breedingId == mostRecentFarrowing.id &&
                  r.type == VaccinationRecord.typePiglet)
                r,
          ];

    final inGestationIds = _inGestationSowIds;
    final sowInGestation = inGestationIds.contains(_selectedSowId);

    final pendingSow = !hasAnyCycle || isHistory || !sowInGestation
        ? <RecommendedVaxItem>[]
        : pendingRecommendations(recommendedSowSchedule, sowRecords);
    final pendingPiglet = !pigletAvailable
        ? <RecommendedVaxItem>[]
        : pendingRecommendations(recommendedPigletSchedule, pigletRecords);
    final pending = pigletView ? pendingPiglet : pendingSow;

    // ---- add / apply helpers bound to the current selection ----

    void addFromSlot({
      required String type,
      required TimelineCol col,
      required String date,
      String? initialName,
      String? initialCategory,
    }) {
      final isPiglet = type == VaccinationRecord.typePiglet;
      // Defensive: no entry point offers a sow add here, but never open one.
      if (!isPiglet && !sowInGestation) return;
      openAddVaxRecordSheet(
        context,
        sowId: _selectedSowId,
        breedingId: isPiglet ? mostRecentFarrowing?.id : viewingBreeding?.id,
        type: type,
        sowLabel: isPiglet
            ? context.tRead('vaxLitterLabel', {'sow': selectedSow?.tagId ?? ''})
            : selectedSow?.tagId ?? '',
        timingKey: col.key,
        timingLabel: col.fullLabel,
        scheduledDate: date,
        cycleAnchor: !isPiglet && hasAnyCycle ? anchor : null,
        initialName: initialName,
        initialCategory: initialCategory,
      );
    }

    void addRecommendation(RecommendedVaxItem item) {
      final cols = pigletView ? pigletCols : sowCols;
      final ref = pigletView ? mostRecentFarrowing?.farrowingDate : anchor;
      if (ref == null) return;
      TimelineCol? col;
      for (final c in cols) {
        if (c.key == item.timingKey) col = c;
      }
      if (col == null) return;
      addFromSlot(
        type: item.type,
        col: col,
        date: colDateOf(cols, item.timingKey, ref)!,
        initialName: item.name,
        initialCategory: item.category,
      );
    }

    Future<void> applyAll() async {
      final ok = await showConfirmDialog(
        context,
        icon: Icons.auto_awesome_rounded,
        iconColor: AppColors.emerald600,
        iconBackground: AppColors.emerald100,
        title: context.tRead('vaxApplyScheduleConfirmTitle'),
        message: context.tRead('vaxApplyScheduleConfirmMessage'),
        confirmLabel: context.tRead('vaxApplyScheduleButton'),
        confirmColor: AppColors.emerald600,
      );
      if (!ok || !context.mounted) return;
      final cols = pigletView ? pigletCols : sowCols;
      final ref = pigletView ? mostRecentFarrowing?.farrowingDate : anchor;
      final breedingId =
          pigletView ? mostRecentFarrowing?.id : viewingBreeding?.id;
      if (pending.isEmpty || ref == null || breedingId == null) return;
      final controller = context.read<VaccinationController>();
      setState(() => _applying = true);
      try {
        final result = await controller.createMany([
          for (final item in pending)
            () => controller.api.create(
                  sowId: _selectedSowId,
                  breedingId: breedingId,
                  type: item.type,
                  category: item.category,
                  name: item.name,
                  timingKey: item.timingKey,
                  scheduledDate: colDateOf(cols, item.timingKey, ref),
                ),
        ]);
        if (!context.mounted) return;
        if (result.failed == 0) {
          showSnack(context,
              context.tRead('vaxScheduleAppliedSuccess', {'n': result.created}));
        } else {
          showSnack(
            context,
            context.tRead('vaxScheduleAppliedPartial', {
              'created': result.created,
              'failed': result.failed,
            }),
            isError: true,
          );
        }
      } finally {
        if (mounted) setState(() => _applying = false);
      }
    }

    // ---- layout ----

    final children = <Widget>[
      _SowPickerCard(
        sows: activeSows,
        inGestationSowIds: inGestationIds,
        selectedSowId: _selectedSowId,
        pigletView: pigletView,
        pigletAvailable: pigletAvailable,
        onSow: (id) => setState(() {
          _selectedSowId = id;
          _resetForSow();
        }),
        onView: (piglet) => setState(() => _pigletView = piglet),
        onPigletUnavailable: () => showSnack(
            context, context.tRead('vaxPigletViewUnavailableHint')),
      ),
      if (pending.isNotEmpty)
        _RecommendedBanner(
          count: pending.length,
          busy: _applying,
          onView: () => openRecommendedScheduleSheet(
            context,
            cols: pigletView ? pigletCols : sowCols,
            pending: pending,
            onAdd: addRecommendation,
          ),
          onApplyAll: applyAll,
        ),
    ];

    if (!pigletView) {
      if (!sowInGestation) {
        children.add(_Notice(
          text: context.t('vaxAddRequiresGestationNote'),
          icon: Icons.info_outline_rounded,
          tone: _NoticeTone.info,
        ));
      }
      if (hasAnyCycle) {
        children.add(_CycleCard(
          currentBreeding: currentBreeding,
          completedDesc: completedDesc,
          cycleNumbers: cycleNumbers,
          cycleId: _cycleId,
          onSelect: (id) => setState(() => _cycleId = id),
          viewing: viewingBreeding,
          isHistory: isHistory,
          info: viewingBreeding == null
              ? null
              : computeGestationInfo(viewingBreeding, isHistory, today),
        ));
        if (viewingBreeding != null) {
          children.add(VaxTimeline(
            cols: sowCols,
            refDate: anchor!,
            records: sowRecords,
            busyId: vax.busyId,
            readOnly: isHistory || !sowInGestation,
            onAddToCol: (col, date) => addFromSlot(
              type: VaccinationRecord.typeSow,
              col: col,
              date: date,
            ),
            onComplete: _complete,
            onUndo: _undo,
            onEdit: (r) => openEditVaxRecordSheet(context, r),
            onDelete: _delete,
          ));
        } else {
          children.add(_EmptyCard(
            icon: Icons.vaccines_rounded,
            message: context.t('vaxNoActiveCycleMessage'),
          ));
        }
      } else {
        final sorted = [...sowRecords]..sort((a, b) =>
            (a.scheduledDate ?? a.completedDate ?? '')
                .compareTo(b.scheduledDate ?? b.completedDate ?? ''));
        children.addAll([
          _Notice(text: context.t('vaxNoBreedingCycleNotice')),
          Row(
            children: [
              Expanded(
                child: Text(
                  context.t('vaxScheduledRecordsSectionLabel').toUpperCase(),
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 1,
                    color: AppColors.neutral400,
                  ),
                ),
              ),
              if (sowInGestation)
                OutlinedButton.icon(
                  onPressed: () => openAddVaxRecordSheet(
                    context,
                    sowId: _selectedSowId,
                    breedingId: null,
                    type: VaccinationRecord.typeSow,
                    sowLabel: selectedSow?.tagId ?? '',
                  ),
                  icon: const Icon(Icons.add_rounded, size: 18),
                  label: Text(context.t('vaxAddRecordButton')),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.emerald700,
                    backgroundColor: AppColors.emerald50,
                    side: const BorderSide(color: AppColors.emerald200),
                    minimumSize: const Size(0, 40),
                  ),
                ),
            ],
          ),
          if (sorted.isEmpty)
            _EmptyCard(message: context.t('vaxEmptyStateMessage'))
          else
            for (final r in sorted)
              VaxRecordCard(
                key: ValueKey(r.id),
                record: r,
                busy: vax.busyId == r.id,
                onComplete: () => _complete(r),
                onUndo: () => _undo(r),
                onEdit: () => openEditVaxRecordSheet(context, r),
                onDelete: () => _delete(r),
              ),
        ]);
      }
    } else if (mostRecentFarrowing != null) {
      children.add(_LitterInfoCard(
        breeding: mostRecentFarrowing,
        cycleNumber: cycleNumbers[mostRecentFarrowing.id] ?? 0,
        age: computePigletAgeInfo(mostRecentFarrowing.farrowingDate!, today),
      ));
      children.add(VaxTimeline(
        cols: pigletCols,
        refDate: mostRecentFarrowing.farrowingDate!,
        records: pigletRecords,
        busyId: vax.busyId,
        onAddToCol: (col, date) => addFromSlot(
          type: VaccinationRecord.typePiglet,
          col: col,
          date: date,
        ),
        onComplete: _complete,
        onUndo: _undo,
        onEdit: (r) => openEditVaxRecordSheet(context, r),
        onDelete: _delete,
      ));
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i != 0) const SizedBox(height: 10),
            children[i],
          ],
        ],
      ),
    );
  }
}

// ── Building blocks ─────────────────────────────────────────────────────────

BoxDecoration _cardDecoration() => BoxDecoration(
      color: AppColors.white,
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: AppColors.neutral100),
    );

/// In Gestation / Not in Gestation filter chips, the (filtered) sow dropdown,
/// and a slim Sows/Piglets segmented control in one compact card.
/// The "piglets unavailable" explanation is shown on tapping the disabled
/// segment instead of taking a permanent line.
class _SowPickerCard extends StatelessWidget {
  const _SowPickerCard({
    required this.sows,
    required this.inGestationSowIds,
    required this.selectedSowId,
    required this.pigletView,
    required this.pigletAvailable,
    required this.onSow,
    required this.onView,
    required this.onPigletUnavailable,
  });

  final List<Sow> sows;
  final Set<String> inGestationSowIds;
  final String selectedSowId;
  final bool pigletView;
  final bool pigletAvailable;
  final ValueChanged<String> onSow;
  final ValueChanged<bool> onView;
  final VoidCallback onPigletUnavailable;

  static String _sowLabel(Sow s) =>
      '${s.tagId} · ${s.breed.isEmpty ? '—' : s.breed}';

  @override
  Widget build(BuildContext context) {
    final inGestation = [
      for (final s in sows)
        if (inGestationSowIds.contains(s.id)) s,
    ];
    final notInGestation = [
      for (final s in sows)
        if (!inGestationSowIds.contains(s.id)) s,
    ];
    // The filter always matches the selected sow's own status (so it
    // follows a breedings reload); choosing the other one jumps to that
    // group's first sow. Same behaviour as Web.
    final selectedInGestation = inGestationSowIds.contains(selectedSowId);
    final filtered = selectedInGestation ? inGestation : notInGestation;

    void pickFilter(bool wantInGestation) {
      if (wantInGestation == selectedInGestation) return;
      final group = wantInGestation ? inGestation : notInGestation;
      if (group.isNotEmpty) onSow(group.first.id);
    }

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: _cardDecoration(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: _StatusFilterChip(
                  label: context.t('inGestationSectionTitle'),
                  count: inGestation.length,
                  dot: AppColors.emerald500,
                  selected: selectedInGestation,
                  onTap: () => pickFilter(true),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _StatusFilterChip(
                  label: context.t('notInGestationSectionTitle'),
                  count: notInGestation.length,
                  dot: AppColors.blue500,
                  selected: !selectedInGestation,
                  onTap: () => pickFilter(false),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            key: ValueKey('vax-sow-$selectedSowId'),
            initialValue: selectedSowId.isEmpty ? null : selectedSowId,
            isExpanded: true,
            menuMaxHeight: MediaQuery.sizeOf(context).height * 0.6,
            decoration: InputDecoration(
              labelText: context.t('vaxSelectSowLabel'),
              isDense: true,
              prefixIcon: const Icon(Icons.savings_rounded,
                  size: 20, color: AppColors.emerald600),
            ),
            items: [
              for (final s in filtered)
                DropdownMenuItem(
                  value: s.id,
                  child: Text(
                    _sowLabel(s),
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
            ],
            onChanged: (v) {
              if (v != null && v != selectedSowId) onSow(v);
            },
          ),
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.all(3),
            decoration: BoxDecoration(
              color: AppColors.neutral100,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              children: [
                Expanded(
                  child: _Segment(
                    icon: Icons.monitor_heart_rounded,
                    label: context.t('vaxSowViewLabel'),
                    selected: !pigletView,
                    activeColor: AppColors.emerald700,
                    enabled: true,
                    onTap: () => onView(false),
                  ),
                ),
                Expanded(
                  child: _Segment(
                    icon: Icons.child_care_rounded,
                    label: context.t('vaxPigletViewLabel'),
                    selected: pigletView,
                    activeColor: AppColors.pink700,
                    enabled: pigletAvailable,
                    onTap: pigletAvailable
                        ? () => onView(true)
                        : onPigletUnavailable,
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

/// In Gestation / Not in Gestation filter chip — the same chip style as the
/// Health Risk Assessment filter row on this screen (emerald fill when
/// selected, white with a neutral border otherwise), plus a status dot and
/// a count. An empty group is disabled.
class _StatusFilterChip extends StatelessWidget {
  const _StatusFilterChip({
    required this.label,
    required this.count,
    required this.dot,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final int count;
  final Color dot;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final enabled = count > 0 || selected;
    final fg = selected ? AppColors.white : AppColors.neutral600;
    return Semantics(
      button: true,
      selected: selected,
      enabled: enabled,
      child: Opacity(
        opacity: enabled ? 1 : 0.45,
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: enabled ? onTap : null,
          child: Container(
            height: 38,
            padding: const EdgeInsets.symmetric(horizontal: 10),
            decoration: BoxDecoration(
              color: selected ? AppColors.emerald600 : AppColors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: selected ? AppColors.emerald600 : AppColors.neutral200,
              ),
            ),
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 7,
                    height: 7,
                    decoration: BoxDecoration(
                      color: selected ? AppColors.white : dot,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Text(
                    '$label ($count)',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: fg,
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

class _Segment extends StatelessWidget {
  const _Segment({
    required this.icon,
    required this.label,
    required this.selected,
    required this.activeColor,
    required this.enabled,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final Color activeColor;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final fg = selected
        ? activeColor
        : enabled
            ? AppColors.neutral600
            : AppColors.neutral400;
    return Semantics(
      selected: selected,
      enabled: enabled,
      child: Material(
        color: selected ? AppColors.white : Colors.transparent,
        elevation: selected ? 1 : 0,
        shadowColor: Colors.black26,
        borderRadius: BorderRadius.circular(9),
        child: InkWell(
          borderRadius: BorderRadius.circular(9),
          onTap: onTap,
          child: SizedBox(
            height: 38,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(enabled ? icon : Icons.lock_outline_rounded,
                    size: 16, color: fg),
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    label,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: fg,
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

/// Compact "Recommended Health Schedule" banner: title + how many
/// suggestions are still pending, then View / Apply All.
class _RecommendedBanner extends StatelessWidget {
  const _RecommendedBanner({
    required this.count,
    required this.busy,
    required this.onView,
    required this.onApplyAll,
  });

  final int count;
  final bool busy;
  final VoidCallback onView;
  final VoidCallback onApplyAll;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
      decoration: BoxDecoration(
        color: AppColors.emerald50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.emerald100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 32,
                height: 32,
                decoration: const BoxDecoration(
                  color: AppColors.white,
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.auto_awesome_rounded,
                    size: 17, color: AppColors.emerald600),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t('vaxRecommendedScheduleTitle'),
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppColors.neutral800,
                      ),
                    ),
                    Text(
                      context.t('vaxSuggestionsCount', {'n': count}),
                      style: const TextStyle(
                          fontSize: 12, color: AppColors.emerald700),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: SizedBox(
                  height: 40,
                  child: OutlinedButton(
                    onPressed: busy ? null : onView,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.emerald700,
                      backgroundColor: AppColors.white,
                      side: const BorderSide(color: AppColors.emerald200),
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                    ),
                    child: Text(context.t('vaxViewShort')),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: SizedBox(
                  height: 40,
                  child: ElevatedButton(
                    onPressed: busy ? null : onApplyAll,
                    style: ElevatedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                    ),
                    child: busy
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              valueColor: AlwaysStoppedAnimation<Color>(
                                  AppColors.white),
                            ),
                          )
                        : Text(context.t('vaxApplyRecommendedScheduleButton')),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Cycle switcher + the viewed cycle's gestation summary, merged into one
/// card: single-line cycle chips on top, then "Day X of N" with the week
/// pill and phase, a progress bar, and Bred / Due / Days-to-farrowing.
/// A history cycle shows its farrowing outcome instead.
class _CycleCard extends StatelessWidget {
  const _CycleCard({
    required this.currentBreeding,
    required this.completedDesc,
    required this.cycleNumbers,
    required this.cycleId,
    required this.onSelect,
    required this.viewing,
    required this.isHistory,
    required this.info,
  });

  final Breeding? currentBreeding;
  final List<Breeding> completedDesc;
  final Map<String, int> cycleNumbers;
  final String cycleId;
  final ValueChanged<String> onSelect;
  final Breeding? viewing;
  final bool isHistory;
  final GestationInfo? info;

  @override
  Widget build(BuildContext context) {
    final current = currentBreeding;
    final chips = <Widget>[
      if (current != null)
        _CycleChip(
          label:
              '${context.t('vaxCycleNumberLabel', {'n': cycleNumbers[current.id] ?? 0})} · ${context.t('vaxCurrentCycleOption')}',
          selected: cycleId == 'current',
          current: true,
          onTap: () => onSelect('current'),
        ),
      for (final b in completedDesc)
        _CycleChip(
          label:
              '${context.t('vaxCycleNumberLabel', {'n': cycleNumbers[b.id] ?? 0})} · ${(b.farrowingDate ?? '').isNotEmpty ? formatDate(b.farrowingDate) : context.t('completedLabel')}',
          selected: cycleId == b.id,
          current: false,
          onTap: () => onSelect(b.id),
        ),
    ];

    final b = viewing;
    final i = info;

    return Container(
      decoration: _cardDecoration(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
            child: chips.isEmpty
                ? Text(
                    context.t('vaxNoCyclesFoundLabel'),
                    style: const TextStyle(
                      fontSize: 12,
                      fontStyle: FontStyle.italic,
                      color: AppColors.neutral400,
                    ),
                  )
                : SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        const Icon(Icons.history_rounded,
                            size: 16, color: AppColors.neutral400),
                        const SizedBox(width: 8),
                        for (var k = 0; k < chips.length; k++) ...[
                          if (k != 0) const SizedBox(width: 6),
                          chips[k],
                        ],
                      ],
                    ),
                  ),
          ),
          if (b != null && i != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
              child: isHistory
                  ? _HistorySummary(
                      breeding: b,
                      cycleNumber: cycleNumbers[b.id] ?? 0,
                    )
                  : _GestationSummary(breeding: b, info: i),
            )
          else
            const SizedBox(height: 12),
        ],
      ),
    );
  }
}

class _CycleChip extends StatelessWidget {
  const _CycleChip({
    required this.label,
    required this.selected,
    required this.current,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final bool current;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final active = current ? AppColors.emerald600 : AppColors.neutral800;
    return Semantics(
      selected: selected,
      button: true,
      child: Material(
        color: selected ? active : AppColors.white,
        borderRadius: BorderRadius.circular(999),
        child: InkWell(
          borderRadius: BorderRadius.circular(999),
          onTap: onTap,
          child: Container(
            height: 34,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(999),
              border: Border.all(
                color: selected
                    ? active
                    : current
                        ? AppColors.emerald200
                        : AppColors.neutral200,
              ),
            ),
            child: Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: selected
                    ? AppColors.white
                    : current
                        ? AppColors.emerald700
                        : AppColors.neutral600,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

Color _phaseColor(GestationPhase phase) => switch (phase) {
      GestationPhase.before => AppColors.blue700,
      GestationPhase.farrowing => AppColors.amber700,
      GestationPhase.overdue => AppColors.red700,
      _ => AppColors.neutral700,
    };

Color _phaseBg(GestationPhase phase) => switch (phase) {
      GestationPhase.before => AppColors.blue50,
      GestationPhase.farrowing => AppColors.amber50,
      GestationPhase.overdue => AppColors.red50,
      _ => AppColors.neutral100,
    };

class _GestationSummary extends StatelessWidget {
  const _GestationSummary({required this.breeding, required this.info});

  final Breeding breeding;
  final GestationInfo info;

  @override
  Widget build(BuildContext context) {
    final dtf = info.daysToFarrowing;
    final phaseText = switch (info.phase) {
      GestationPhase.before => context.t('beforeFarrowingPhase'),
      GestationPhase.farrowing => context.t('farrowingPhase'),
      GestationPhase.overdue => context.t('overdueLabel'),
      _ => '',
    };
    final dtfText = dtf == null
        ? '—'
        : dtf > 0
            ? context.t('vaxDaysCountLabel', {'n': dtf})
            : dtf == 0
                ? context.t('vaxTodayExclaim')
                : context.t('vaxDaysOverdueLabel', {'n': -dtf});

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              context.t('dayOfTotalDays', {
                'day': info.gestationDay,
                'total': info.gestationLength,
              }),
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.neutral900,
              ),
            ),
            _Pill(
              text: context.t('weekOfTotalWeeks', {
                'week': info.gestationWeek,
                'total': totalGestationWeeks(info.gestationLength),
              }),
              fg: AppColors.emerald700,
              bg: AppColors.emerald50,
            ),
            if (phaseText.isNotEmpty)
              _Pill(
                text: phaseText,
                fg: _phaseColor(info.phase),
                bg: _phaseBg(info.phase),
              ),
          ],
        ),
        const SizedBox(height: 10),
        _ProgressWithMarker(progress: info.progress),
        const SizedBox(height: 12),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: _Stat(
                label: context.t('vaxBreedingDateLabel'),
                value: formatDate(breeding.breedingDate),
              ),
            ),
            Expanded(
              child: _Stat(
                label: context.t('vaxExpFarrowingLabel'),
                value: formatDate(breeding.expectedFarrowingDate),
              ),
            ),
            Expanded(
              child: _Stat(
                label: context.t('vaxDaysToFarrowingLabel'),
                value: dtfText,
                color: _phaseColor(info.phase),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _HistorySummary extends StatelessWidget {
  const _HistorySummary({required this.breeding, required this.cycleNumber});

  final Breeding breeding;
  final int cycleNumber;

  @override
  Widget build(BuildContext context) {
    final farrowed = (breeding.farrowingDate ?? '').isNotEmpty;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            const Icon(Icons.history_rounded,
                size: 16, color: AppColors.amber600),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                context.t('vaxViewingHistoryCycleLabel', {'n': cycleNumber}),
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppColors.amber700,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        _FieldGrid(columns: 3, fields: [
          (
            label: context.t('vaxBreedingDateLabel'),
            value: formatDate(breeding.breedingDate),
            color: null,
            strong: false,
          ),
          (
            label: context.t('vaxExpFarrowingLabel'),
            value: formatDate(breeding.expectedFarrowingDate),
            color: null,
            strong: false,
          ),
          if (farrowed) ...[
            (
              label: context.t('vaxActualFarrowingLabel'),
              value: formatDate(breeding.farrowingDate),
              color: AppColors.emerald700,
              strong: true,
            ),
            (
              label: context.t('vaxActualGestationLabel'),
              value: context.t('vaxDaysCountLabel', {
                'n': vaxDaysBetween(
                    breeding.breedingDate, breeding.farrowingDate!),
              }),
              color: null,
              strong: false,
            ),
            (
              label: context.t('vaxBornAliveLabel'),
              value: '${breeding.bornAlive ?? '—'}',
              color: null,
              strong: false,
            ),
            (
              label: context.t('vaxTotalBornLabel'),
              value: '${breeding.totalBorn ?? '—'}',
              color: null,
              strong: false,
            ),
          ],
        ]),
      ],
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.text, required this.fg, required this.bg});

  final String text;
  final Color fg;
  final Color bg;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        text,
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value, this.color});

  final String label;
  final String value;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
          ),
          const SizedBox(height: 2),
          Text(
            value.isEmpty ? '—' : value,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: color ?? AppColors.neutral800,
            ),
          ),
        ],
      ),
    );
  }
}

/// [columns]-wide key/value grid.
class _FieldGrid extends StatelessWidget {
  const _FieldGrid({required this.fields, this.columns = 2});

  final List<({String label, String value, Color? color, bool strong})> fields;
  final int columns;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        const gap = 10.0;
        final w = (constraints.maxWidth - gap * (columns - 1)) / columns;
        return Wrap(
          spacing: gap,
          runSpacing: 10,
          children: [
            for (final f in fields)
              SizedBox(
                width: w,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      f.label,
                      style: const TextStyle(
                          fontSize: 11, color: AppColors.neutral500),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      f.value.isEmpty ? '—' : f.value,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: f.strong ? FontWeight.w700 : FontWeight.w600,
                        color: f.color ?? AppColors.neutral800,
                      ),
                    ),
                  ],
                ),
              ),
          ],
        );
      },
    );
  }
}

class _ProgressWithMarker extends StatelessWidget {
  const _ProgressWithMarker({required this.progress});

  final int progress;

  @override
  Widget build(BuildContext context) {
    final fraction = (progress / 100).clamp(0.0, 1.0);
    return Semantics(
      label: context.t('vaxProgressGestationLabel', {'progress': progress}),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final w = constraints.maxWidth;
          const dot = 14.0;
          final left = (w * fraction - dot / 2).clamp(0.0, w - dot);
          return SizedBox(
            height: dot,
            child: Stack(
              alignment: Alignment.centerLeft,
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: LinearProgressIndicator(
                    value: fraction,
                    minHeight: 8,
                    backgroundColor: AppColors.neutral100,
                    valueColor: const AlwaysStoppedAnimation<Color>(
                        AppColors.emerald500),
                  ),
                ),
                Positioned(
                  left: left,
                  child: Container(
                    width: dot,
                    height: dot,
                    decoration: BoxDecoration(
                      color: AppColors.white,
                      shape: BoxShape.circle,
                      border:
                          Border.all(color: AppColors.emerald600, width: 2),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _LitterInfoCard extends StatelessWidget {
  const _LitterInfoCard({
    required this.breeding,
    required this.cycleNumber,
    required this.age,
  });

  final Breeding breeding;
  final int cycleNumber;
  final ({int ageInDays, int ageInWeeks}) age;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: _cardDecoration(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _FieldGrid(columns: 3, fields: [
            (
              label: context.t('sow'),
              value: breeding.sowNumber,
              color: AppColors.neutral900,
              strong: true,
            ),
            (
              label: context.t('vaxFarrowingDateLabel'),
              value: formatDate(breeding.farrowingDate),
              color: null,
              strong: false,
            ),
            (
              label: context.t('vaxCycleLabelShort'),
              value: context.t('vaxCycleHashLabel', {'n': cycleNumber}),
              color: AppColors.neutral600,
              strong: false,
            ),
            (
              label: context.t('vaxBornAliveLabel'),
              value: '${breeding.bornAlive ?? '—'}',
              color: null,
              strong: false,
            ),
            (
              label: context.t('vaxTotalBornLabel'),
              value: '${breeding.totalBorn ?? '—'}',
              color: null,
              strong: false,
            ),
            (
              label: context.t('vaxPigletAgeLabel'),
              value: context.t('vaxPigletAgeValueLabel', {
                'day': age.ageInDays,
                'week': age.ageInWeeks,
              }),
              color: AppColors.pink700,
              strong: true,
            ),
          ]),
          const SizedBox(height: 10),
          Align(
            alignment: Alignment.centerLeft,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              decoration: BoxDecoration(
                color: AppColors.pink50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.pink100),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 8,
                    height: 8,
                    decoration: const BoxDecoration(
                      color: AppColors.pink700,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    context.t('vaxCurrentAgeLabel', {'day': age.ageInDays}),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.pink700,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

enum _NoticeTone { neutral, info }

class _Notice extends StatelessWidget {
  const _Notice({
    required this.text,
    this.icon = Icons.savings_rounded,
    this.tone = _NoticeTone.neutral,
  });

  final String text;
  final IconData icon;
  final _NoticeTone tone;

  @override
  Widget build(BuildContext context) {
    final info = tone == _NoticeTone.info;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: info ? AppColors.blue50 : AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
            color: info ? AppColors.blue200 : AppColors.neutral200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon,
              size: 18,
              color: info ? AppColors.blue600 : AppColors.neutral400),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: TextStyle(
                fontSize: 13,
                height: 1.4,
                color: info ? AppColors.blue700 : AppColors.neutral600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyCard extends StatelessWidget {
  const _EmptyCard({required this.message, this.title, this.icon});

  final String message;
  final String? title;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 36, horizontal: 24),
      decoration: _cardDecoration(),
      child: Column(
        children: [
          if (icon != null) ...[
            Icon(icon, size: 56, color: AppColors.neutral300),
            const SizedBox(height: 12),
          ],
          if (title != null) ...[
            Text(
              title!,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral700,
              ),
            ),
            const SizedBox(height: 4),
          ],
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

class _StatusBox extends StatelessWidget {
  const _StatusBox({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.red50,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.red200),
        ),
        child: Column(
          children: [
            Text(message,
                textAlign: TextAlign.center,
                style: const TextStyle(color: AppColors.red700)),
            const SizedBox(height: 12),
            OutlinedButton(
                onPressed: onRetry, child: Text(context.t('tryAgain'))),
          ],
        ),
      ),
    );
  }
}
