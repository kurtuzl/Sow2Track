import 'package:flutter/material.dart';
import '../../shared/widgets/rise_in.dart';
import 'package:provider/provider.dart';

import '../../breeding/sheets/create_breeding_sheet.dart';
import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../state/breeding_controller.dart';
import '../../state/caretaker_controller.dart';
import 'after_farrowing_card.dart';
import 'awaiting_confirmation_section.dart';
import 'empty_gestations.dart';
import 'gestation_card.dart';
import '../../models/notification.dart';
import '../../shared/widgets/highlight_frame.dart';

enum GestationView { gestation, awaiting, rebreed, after }

/// The Near Farrowing / Overdue stat cards filter In Gestation.
enum DueFilter { all, near, overdue }

/// Owner Home lists — same as Web's Sow in Gestation page: one switch with a
/// coloured dot and a count for each list (In Gestation / Awaiting Check /
/// Needs Rebreeding), the same look as Health and Sows & Boars. In
/// Gestation has "Who farrows" chips (when the farm has a caretaker) and
/// follows the stat cards' Near Farrowing / Overdue filter. [view] /
/// [dueFilter] come from Home (the stat cards change them); without them
/// the lists keep their own. "New Breeding" is the Home screen's floating
/// button.
class GestationLists extends StatefulWidget {
  const GestationLists({
    super.key,
    required this.pending,
    required this.confirmed,
    this.view,
    this.onViewChanged,
    this.dueFilter,
    this.onDueFilterChanged,
    this.highlight,
    this.focusSowId,
  });

  /// "View all sows" from a heat check task: this sow's card is outlined.
  final AwaitingNotificationLaunch? highlight;

  /// From a Calendar card: only her card — no tabs or filters.
  final String? focusSowId;

  final List<Breeding> pending;
  final List<Breeding> confirmed;
  final GestationView? view;
  final ValueChanged<GestationView>? onViewChanged;
  final DueFilter? dueFilter;
  final ValueChanged<DueFilter>? onDueFilterChanged;

  @override
  State<GestationLists> createState() => _GestationListsState();
}

class _GestationListsState extends State<GestationLists> {
  GestationView _ownView = GestationView.gestation;
  DueFilter _ownDue = DueFilter.all;

  /// Sows in Gestation: 'all' / 'caretaker' (a caretaker records it) / 'owner'.
  String _farrowFilter = 'all';

  GestationView get _view => widget.view ?? _ownView;
  DueFilter get _due => widget.dueFilter ?? _ownDue;

  void _setView(GestationView v) {
    widget.onViewChanged?.call(v);
    if (widget.view == null) setState(() => _ownView = v);
  }

  void _setDue(DueFilter d) {
    widget.onDueFilterChanged?.call(d);
    if (widget.dueFilter == null) setState(() => _ownDue = d);
  }

  @override
  Widget build(BuildContext context) {
    final focus = widget.focusSowId;
    bool hers(String sowId) => focus == null || sowId == focus;
    final needsRebreeding = widget.pending
        .where((b) => b.pregnancyStatus == Breeding.statusUnsuccessful && hers(b.sowId))
        .toList();
    final awaitingCheck = widget.pending
        .where((b) => b.pregnancyStatus != Breeding.statusUnsuccessful && hers(b.sowId))
        .toList();
    final c = context.read<BreedingController>();
    final afterFarrowing = [for (final a in c.afterFarrowing) if (hers(a.sow.id)) a];
    final shown = [
      for (final b in widget.confirmed)
        if (focus != null ? b.sowId == focus : (_farrowFilter == 'all' || (_farrowFilter == 'caretaker') == (b.farrowingCaretakerId != null)) &&
            switch (_due) {
              DueFilter.all => true,
              DueFilter.near => c.daysRemaining(b) >= 0 && c.daysRemaining(b) <= 7,
              DueFilter.overdue => c.daysRemaining(b) < 0,
            })
          b,
    ];
    final hasCaretaker =
        (context.watch<CaretakerController?>()?.caretakers.any((x) => x.status == CaretakerStatus.active) ??
                false) ||
            widget.confirmed.any((b) => b.farrowingCaretakerId != null);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // One switch, same as Health and Sows & Boars.
        if (focus == null) ...[
        Container(
          key: const Key('gestationViewTabs'),
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(12)),
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (view, labelKey, count, dot) in [
                  (GestationView.gestation, 'inGestation', widget.confirmed.length, AppColors.emerald600),
                  (GestationView.awaiting, 'awaitingCheckGroup', awaitingCheck.length, AppColors.amber500),
                  (GestationView.rebreed, 'needsRebreedingGroup', needsRebreeding.length, AppColors.red500),
                  (GestationView.after, 'afterFarrowingPhase', c.afterFarrowing.length, AppColors.pink500),
                ])
                  Expanded(
                    child: GestationViewTab(
                      key: Key('gestationTab-${view.name}'),
                      label: context.t(labelKey),
                      count: count,
                      dot: dot,
                      active: _view == view,
                      onTap: () => _setView(view),
                    ),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        ],
        // After Farrowing: until her litter is weaned — then she's Open.
        // Switching tabs: the new tab's content rises in (core/motion.dart).
        if (_view == GestationView.after) RiseIn(key: const ValueKey('after'), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (focus == null) ...[
            Text(
              context.t('afHint'),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
            const SizedBox(height: 12),
          ],
          if (afterFarrowing.isEmpty)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 24, horizontal: 16),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.neutral200),
              ),
              child: Text(
                context.t('afEmpty'),
                key: const Key('afterFarrowingEmpty'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
              ),
            ),
          for (final (i, a) in afterFarrowing.indexed)
            RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            HighlightFrame(
              markKey: JustDone.sow(a.sow.id),
              child: AfterFarrowingCard(breeding: a.breeding, sow: a.sow),
            ),
            const SizedBox(height: 12),
            ])),
        ])) else if (_view != GestationView.gestation)
          RiseIn(key: ValueKey(_view), child: AwaitingConfirmationSection(
            pending: _view == GestationView.rebreed ? needsRebreeding : awaitingCheck,
            group: _view == GestationView.rebreed ? AwaitingGroup.needsRebreeding : AwaitingGroup.awaitingCheck,
            highlight: widget.highlight,
          ))
        else if (widget.confirmed.isEmpty)
          EmptyGestations(onCreate: () => openCreateBreedingSheet(context))
        else RiseIn(key: const ValueKey('gestation'), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          // Who farrows — only when the farm has a caretaker. Same chips as
          // the Calendar's.
          if (hasCaretaker && focus == null) ...[
            Column(
              key: const Key('farrowFilter'),
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  context.t('whoFarrowsLabel').toUpperCase(),
                  style: const TextStyle(
                      fontSize: 11, fontWeight: FontWeight.w600, letterSpacing: 0.5, color: AppColors.neutral400),
                ),
                const SizedBox(height: 6),
                Container(
                  padding: const EdgeInsets.all(3),
                  decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(10)),
                  child: Row(
                    children: [
                      for (final (key, label) in [
                        ('all', '${context.t('filterAll')} (${widget.confirmed.length})'),
                        (
                          'caretaker',
                          context.t('farrowFilterCaretaker',
                              {'n': widget.confirmed.where((b) => b.farrowingCaretakerId != null).length})
                        ),
                        (
                          'owner',
                          context.t('farrowFilterMe',
                              {'n': widget.confirmed.where((b) => b.farrowingCaretakerId == null).length})
                        ),
                      ])
                        Expanded(
                          child: GestureDetector(
                            key: Key('farrowFilter-$key'),
                            behavior: HitTestBehavior.opaque,
                            onTap: () => setState(() => _farrowFilter = key),
                            child: Container(
                              alignment: Alignment.center,
                              padding: const EdgeInsets.symmetric(vertical: 7, horizontal: 4),
                              decoration: BoxDecoration(
                                color: _farrowFilter == key ? AppColors.white : Colors.transparent,
                                borderRadius: BorderRadius.circular(8),
                                boxShadow: _farrowFilter == key
                                    ? const [BoxShadow(color: Color(0x14000000), blurRadius: 2, offset: Offset(0, 1))]
                                    : null,
                              ),
                              child: Text(
                                label,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600,
                                  color: _farrowFilter == key ? AppColors.emerald700 : AppColors.neutral500,
                                ),
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
          ],
          // From a stat card: say what's shown, with a way back.
          if (_due != DueFilter.all && focus == null) ...[
            Wrap(
              key: const Key('dueFilterNote'),
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              children: [
                Text(
                  context.t(_due == DueFilter.near ? 'showingNearFarrowing' : 'showingOverdue'),
                  style: const TextStyle(fontSize: 13, color: AppColors.neutral600),
                ),
                GestureDetector(
                  key: const Key('dueFilterClear'),
                  onTap: () => _setDue(DueFilter.all),
                  child: Text(
                    context.t('showAllSows'),
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.emerald700),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
          ],
          if (shown.isEmpty)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 24, horizontal: 16),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.neutral200),
              ),
              child: Text(
                context.t('awaitingGroupEmpty'),
                key: const Key('gestationFilterEmpty'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
              ),
            ),
          for (final (i, b) in shown.indexed)
            RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            HighlightFrame(markKey: JustDone.sow(b.sowId), child: GestationCard(breeding: b)),
            const SizedBox(height: 12),
            ])),
        ])),
      ],
    );
  }
}

/// One choice on the switch: a coloured dot and the count, the name under
/// it (wraps onto two lines on a narrow phone); white when picked.
class GestationViewTab extends StatelessWidget {
  const GestationViewTab({
    super.key,
    required this.label,
    required this.count,
    required this.dot,
    required this.active,
    required this.onTap,
    this.alert = false,
    this.alertKey,
  });

  final String label;
  final int count;
  final Color dot;
  final bool active;
  final VoidCallback onTap;

  /// Something needs doing now (e.g. a heat check due) — a small amber
  /// "!" badge beside the count.
  final bool alert;
  final Key? alertKey;

  @override
  Widget build(BuildContext context) {
    final color = active ? AppColors.neutral900 : AppColors.neutral500;
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Container(
        alignment: Alignment.topCenter,
        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
        decoration: BoxDecoration(
          color: active ? AppColors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
          boxShadow: active
              ? const [BoxShadow(color: Color(0x14000000), blurRadius: 2, offset: Offset(0, 1))]
              : null,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(width: 8, height: 8, decoration: BoxDecoration(color: dot, shape: BoxShape.circle)),
                const SizedBox(width: 6),
                Text('$count', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: color)),
                if (alert) ...[
                  const SizedBox(width: 6),
                  Container(
                    key: alertKey,
                    width: 14,
                    height: 14,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(color: AppColors.amber500, shape: BoxShape.circle),
                    child: const Text('!',
                        style: TextStyle(fontSize: 10, height: 1, fontWeight: FontWeight.w800, color: AppColors.white)),
                  ),
                ],
              ],
            ),
            const SizedBox(height: 2),
            // Always two lines' room, so all four tabs are even.
            SizedBox(
              height: 30,
              child: Align(
                alignment: Alignment.topCenter,
                child: Text(
                  label,
                  textAlign: TextAlign.center,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 12, height: 1.25, fontWeight: FontWeight.w600, color: color),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Small rounded chip — light green when picked (same as Web's).
class SoftFilterChip extends StatelessWidget {
  const SoftFilterChip({super.key, required this.label, required this.active, required this.onTap});

  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: active ? AppColors.emerald50 : AppColors.white,
      shape: StadiumBorder(side: BorderSide(color: active ? AppColors.emerald200 : AppColors.neutral200)),
      child: InkWell(
        customBorder: const StadiumBorder(),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: active ? FontWeight.w600 : FontWeight.w500,
              color: active ? AppColors.emerald700 : AppColors.neutral600,
            ),
          ),
        ),
      ),
    );
  }
}
