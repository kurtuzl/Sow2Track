import '../../shared/widgets/pen_controls.dart';
import '../../core/pens.dart';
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
import 'breeding_short_rows.dart';
import '../../shared/widgets/short_list.dart';
import '../../models/notification.dart';
import '../../shared/widgets/highlight_frame.dart';
import '../../shared/widgets/lucide_icons.dart';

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

  /// Sows in Gestation: 'all' / 'owner' (you farrow her) / a caretaker's id.
  String _farrowFilter = 'all';

  /// The Pen filter (farms that record pens), remembered on this device —
  /// only that pen's sows, still most urgent first. Same as Web.
  String _pen = '';

  /// Short list: one row per sow, tap one for her card. Same as Web.
  final _short = ShortListModel('gestation');

  @override
  void initState() {
    super.initState();
    _short.addListener(_shortChanged);
    _short.load();
    loadPenFilter('gestation').then((v) => mounted ? setState(() => _pen = v) : null);
  }

  void _shortChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _short.removeListener(_shortChanged);
    _short.dispose();
    super.dispose();
  }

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
    final sowsAll = context.watch<BreedingController>().sows.where((s) => !s.archived).toList();
    final pens = farmPens(sowsAll.map((s) => s.pen));
    String penOf(String sowId) => sowsAll.where((s) => s.id == sowId).firstOrNull?.pen ?? '';
    bool hers(String sowId) =>
        focus == null ? (pens.isEmpty || inPen(penOf(sowId), _pen)) : sowId == focus;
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
        if (focus != null
            ? b.sowId == focus
            : hers(b.sowId) && switch (_farrowFilter) {
                  'all' => true,
                  'owner' => b.farrowingCaretakerId == null,
                  final id => b.farrowingCaretakerId == id,
                } &&
            switch (_due) {
              DueFilter.all => true,
              DueFilter.near => c.daysRemaining(b) >= 0 && c.daysRemaining(b) <= 7,
              DueFilter.overdue => c.daysRemaining(b) < 0,
            })
          b,
    ];
    final caretakers = context.watch<CaretakerController?>()?.caretakers ?? const <Caretaker>[];
    // One chip each: every active caretaker (even at 0), plus anyone still
    // given a farrowing — same as Web.
    final farrowerIds = {
      for (final x in caretakers)
        if (x.status == CaretakerStatus.active) x.id,
      for (final b in widget.confirmed)
        if (b.farrowingCaretakerId != null) b.farrowingCaretakerId!,
    };
    final hasCaretaker = farrowerIds.isNotEmpty;
    // One sow shown (from the Calendar): always her full card.
    final shortOn = _short.on && focus == null;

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
                  (GestationView.gestation, 'inGestation', widget.confirmed.where((b) => hers(b.sowId)).length, AppColors.emerald500),
                  (GestationView.awaiting, 'awaitingCheckGroup', awaitingCheck.length, AppColors.amber500),
                  (GestationView.rebreed, 'needsRebreedingGroup', needsRebreeding.length, AppColors.red500),
                  (GestationView.after, 'afterFarrowingPhase', afterFarrowing.length, AppColors.pink500),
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
        Wrap(
          spacing: 16,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            if (pens.isNotEmpty)
              PenFilter(
                pens: [for (final s in sowsAll) s.pen],
                value: _pen,
                onChanged: (v) {
                  setState(() => _pen = v);
                  savePenFilter('gestation', v);
                },
              ),
            // Short list: one row per sow, tap one for her card.
            ShortListSwitch(on: _short.on, onChanged: _short.setOn),
          ],
        ),
        const SizedBox(height: 12),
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
          if (shortOn) ShortListTop(model: _short, count: afterFarrowing.length),
          for (final (i, a) in afterFarrowing.indexed)
            RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (shortOn && _short.openId != a.breeding.id) ...[
              HighlightFrame(
                markKey: JustDone.sow(a.sow.id),
                child: AfterFarrowingShortRow(breeding: a.breeding, name: a.sow.tagId, onOpen: () => _short.toggle(a.breeding.id)),
              ),
              const SizedBox(height: 8),
            ] else ...[
            OpenCardIf(
              open: shortOn,
              id: a.breeding.id,
              onHide: _short.close,
              child: HighlightFrame(
              markKey: JustDone.sow(a.sow.id),
              child: AfterFarrowingCard(breeding: a.breeding, sow: a.sow, showSowDied: true),
            ),
            ),
            const SizedBox(height: 12),
            ],
            ])),
        ])) else if (_view != GestationView.gestation)
          RiseIn(key: ValueKey(_view), child: AwaitingConfirmationSection(
            pending: _view == GestationView.rebreed ? needsRebreeding : awaitingCheck,
            group: _view == GestationView.rebreed ? AwaitingGroup.needsRebreeding : AwaitingGroup.awaitingCheck,
            highlight: widget.highlight,
            short: shortOn ? _short : null,
          ))
        else if (widget.confirmed.isEmpty)
          EmptyGestations(onCreate: () => openCreateBreedingSheet(context))
        else RiseIn(key: const ValueKey('gestation'), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          // Who farrows — only when the farm has a caretaker: you, then one
          // chip per caretaker, in a row that scrolls sideways.
          if (hasCaretaker && focus == null) ...[
            WhoFarrowsChipRow(
              key: const Key('farrowFilter'),
              chips: [
                for (final (key, label) in [
                  ('all', '${context.t('filterAll')} (${widget.confirmed.length})'),
                  (
                    'owner',
                    context.t('youRecordGroup',
                        {'n': widget.confirmed.where((b) => b.farrowingCaretakerId == null).length})
                  ),
                  for (final id in farrowerIds)
                    (
                      id,
                      '${caretakers.where((x) => x.id == id).firstOrNull?.name ?? context.t('dashColCaretaker')}'
                          ' (${widget.confirmed.where((b) => b.farrowingCaretakerId == id).length})'
                    ),
                ])
                  SoftFilterChip(
                    key: Key('farrowFilter-$key'),
                    label: label,
                    active: _farrowFilter == key,
                    onTap: () => setState(() => _farrowFilter = key),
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
          if (shortOn) ShortListTop(model: _short, count: shown.length),
          for (final (i, b) in shown.indexed)
            RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (shortOn && _short.openId != b.id) ...[
              HighlightFrame(markKey: JustDone.sow(b.sowId), child: GestationShortRow(breeding: b, onOpen: () => _short.toggle(b.id))),
              const SizedBox(height: 8),
            ] else ...[
            OpenCardIf(
              open: shortOn,
              id: b.id,
              onHide: _short.close,
              child: HighlightFrame(markKey: JustDone.sow(b.sowId), child: GestationCard(breeding: b, showSowDied: true)),
            ),
            const SizedBox(height: 12),
            ],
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

/// "Who farrows" and its chips in one row that scrolls sideways. Each side
/// with chips hidden past it fades out and gets a small round button
/// (‹ / ›) that scrolls that way. Same on Owner and Caretaker Home.
class WhoFarrowsChipRow extends StatefulWidget {
  const WhoFarrowsChipRow({super.key, required this.chips});

  final List<Widget> chips;

  @override
  State<WhoFarrowsChipRow> createState() => _WhoFarrowsChipRowState();
}

class _WhoFarrowsChipRowState extends State<WhoFarrowsChipRow> {
  final _scroll = ScrollController();
  bool _atStart = true;
  bool _atEnd = true;

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  bool _onMetrics(ScrollMetrics m) {
    final atStart = m.pixels <= m.minScrollExtent + 1;
    final atEnd = m.pixels >= m.maxScrollExtent - 1;
    if (atStart != _atStart || atEnd != _atEnd) {
      setState(() {
        _atStart = atStart;
        _atEnd = atEnd;
      });
    }
    return false;
  }

  /// Scrolls most of a screen's width that way (+1 right, -1 left).
  void _page(int direction) {
    final m = _scroll.position;
    _scroll.animateTo(
      (m.pixels + direction * m.viewportDimension * 0.7).clamp(0.0, m.maxScrollExtent),
      duration: const Duration(milliseconds: 300),
      curve: Curves.easeOut,
    );
  }

  Widget _fade({required bool left}) => IgnorePointer(
        child: Container(
          width: 44,
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: left ? Alignment.centerRight : Alignment.centerLeft,
              end: left ? Alignment.centerLeft : Alignment.centerRight,
              colors: [AppColors.neutral50.withValues(alpha: 0), AppColors.neutral50],
              stops: const [0, 0.8],
            ),
          ),
        ),
      );

  Widget _arrow({required bool left}) => Center(
        child: Material(
          key: Key(left ? 'whoFarrowsBack' : 'whoFarrowsMore'),
          color: AppColors.white,
          shape: const CircleBorder(side: BorderSide(color: AppColors.neutral200)),
          elevation: 1,
          shadowColor: const Color(0x14000000),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: () => _page(left ? -1 : 1),
            child: Tooltip(
              message: context.t(left ? 'showPreviousChips' : 'showMoreChips'),
              child: SizedBox(
                width: 28,
                height: 28,
                child: Center(
                  child: LucideIcon(left ? Lucide.chevronLeft : Lucide.chevronRight,
                      size: 16, color: AppColors.neutral600),
                ),
              ),
            ),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('whoFarrowsLabel').toUpperCase(),
          style: const TextStyle(
              fontSize: 11, fontWeight: FontWeight.w600, letterSpacing: 0.5, color: AppColors.neutral400),
        ),
        const SizedBox(height: 6),
        Stack(
          children: [
            NotificationListener<ScrollMetricsNotification>(
              onNotification: (n) => _onMetrics(n.metrics),
              child: NotificationListener<ScrollNotification>(
                onNotification: (n) => _onMetrics(n.metrics),
                child: SingleChildScrollView(
                  key: const Key('whoFarrowsScroll'),
                  controller: _scroll,
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final (i, chip) in widget.chips.indexed) ...[
                        if (i > 0) const SizedBox(width: 8),
                        chip,
                      ],
                    ],
                  ),
                ),
              ),
            ),
            if (!_atStart) ...[
              Positioned(left: 0, top: 0, bottom: 0, child: _fade(left: true)),
              Positioned(left: 0, top: 0, bottom: 0, child: _arrow(left: true)),
            ],
            if (!_atEnd) ...[
              Positioned(right: 0, top: 0, bottom: 0, child: _fade(left: false)),
              Positioned(right: 0, top: 0, bottom: 0, child: _arrow(left: false)),
            ],
          ],
        ),
      ],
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
