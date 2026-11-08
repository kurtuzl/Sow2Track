import '../../core/pens.dart';
import '../../shared/widgets/pen_controls.dart';
import 'package:flutter/material.dart';
import '../../core/sow_order.dart';
import 'package:provider/provider.dart';
import '../../models/health_assessment.dart';
import '../../sow_condition/widgets/health_search.dart';
import '../../state/my_sow_condition_controller.dart';

import '../../core/app_colors.dart';
import '../../core/route_observer.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/sow.dart';
import '../../sow/widgets/sow_stat_card.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/vaccination_controller.dart';
import '../../models/vaccination_record.dart';
import '../home/widgets/caretaker_app_bar.dart';
import '../home/widgets/caretaker_drawer.dart';
import '../widgets/not_joined_farm_view.dart';
import 'caretaker_sow_detail_screen.dart';
import '../../sow/widgets/sow_list_card.dart';
import '../../sow/widgets/sow_short_row.dart';
import '../../shared/widgets/short_list.dart';
import '../../sow/sow_management_screen.dart' show SowFilterChip;
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Caretaker Sow Management — replaces the earlier "All Sows / My Assigned
/// Sows" tabbed screen (Phase 4), which user testing found confusing: a
/// Caretaker only ever needs to see sows they're actually responsible for,
/// never a farm-wide browse. Deliberately uses `GET /api/sows/mine` via the
/// already-loaded [MyHomeController] — the exact same data Home's "My
/// Assigned Sows" section shows — rather than the farm-wide
/// `GET /api/sows/farm-visible` list endpoint, which this screen no longer
/// calls at all (that endpoint itself stays on the backend, unused but
/// intact, since removing it wasn't asked for and single-sow fetch for the
/// Detail screen still depends on its sibling `/farm-visible/:id`).
///
/// Visually mirrors Owner's `SowManagementScreen` (title/subtitle band,
/// [SowStatCards] summary, search field, sow cards) so the Caretaker side
/// reads as the same product with a restricted scope — "Sow Management",
/// never "Sow & Boar Management" (the Caretaker doesn't manage boars), no
/// Register/Add control, and every count/search here is scoped to
/// [MyHomeController.sows] alone — never another caretaker's or an
/// unassigned sow, which this screen has no way to even fetch.
class CaretakerSowManagementScreen extends StatefulWidget {
  const CaretakerSowManagementScreen({super.key});

  @override
  State<CaretakerSowManagementScreen> createState() => _CaretakerSowManagementScreenState();
}

enum _StatusTab { all, inGestation, awaiting, lactating, open }

class _CaretakerSowManagementScreenState extends State<CaretakerSowManagementScreen> with RouteAware {
  final _search = TextEditingController();
  String _query = '';
  // "Health issues": only the sows whose last check has a problem. Same as Web.
  bool _issuesOnly = false;
  _StatusTab _tab = _StatusTab.all;
  // Pens: the Pen filter and "Group by pen" (remembered on this device),
  // same as the Owner's list.
  String _pen = '';
  bool _grouped = true;
  // Short list: one row per sow, tap one for her card. Same as the Owner's.
  final _short = ShortListModel('farmSows');

  @override
  void initState() {
    super.initState();
    _short.addListener(_shortChanged);
    _short.load();
    loadGroupByPen().then((on) => mounted ? setState(() => _grouped = on) : null);
    loadPenFilter('farmSows').then((v) => mounted ? setState(() => _pen = v) : null);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final isActive =
          context.read<MyCaretakerController>().record?.status == CaretakerStatus.active;
      if (!isActive) return;
      context.read<MyHomeController>().ensureLoaded();
      // For each card's "Next" care line — extra.
      final vax = context.read<MyVaccinationController?>();
      if (vax != null && !vax.initialised) vax.load().ignore();
      // Each sow's last health check ("Health issues") — extra.
      final health = context.read<MySowConditionController?>();
      if (health != null && !health.initialised) health.load(silent: true).ignore();
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    caretakerRouteObserver.subscribe(this, ModalRoute.of(context)!);
  }

  void _shortChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _short.removeListener(_shortChanged);
    _short.dispose();
    caretakerRouteObserver.unsubscribe(this);
    _search.dispose();
    super.dispose();
  }

  // Fires when a route pushed on top of this screen (Sow Detail) is popped
  // back to it — refreshes the assigned-sow list so data changed while away
  // (new breeding, a farrowing just recorded, a permission change) isn't
  // left stale. Pull-to-refresh on the list itself is unaffected.
  @override
  void didPopNext() {
    final isActive =
        context.read<MyCaretakerController>().record?.status == CaretakerStatus.active;
    if (!isActive) return;
    context.read<MyHomeController>().load(silent: true);
  }

  void _openDetail(String sowId) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => CaretakerSowDetailScreen(sowId: sowId)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final record = context.watch<MyCaretakerController>().record;
    if (record?.status != CaretakerStatus.active) {
      return Scaffold(
        backgroundColor: AppColors.neutral50,
        appBar: const CaretakerAppBar(),
        drawer: const CaretakerDrawer(current: CaretakerDestination.sowManagement),
        body: NotJoinedFarmView(caretakerId: record?.id),
      );
    }

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.sowManagement),
      body: _Body(
        search: _search,
        query: _query,
        onQuery: (v) => setState(() => _query = v),
        issuesOnly: _issuesOnly,
        onIssuesOnly: (on) => setState(() => _issuesOnly = on),
        tab: _tab,
        onTab: (t) => setState(() => _tab = t),
        onOpen: _openDetail,
        penFilter: _pen,
        onPenFilter: (v) {
          setState(() => _pen = v);
          savePenFilter('farmSows', v);
        },
        grouped: _grouped,
        onGrouped: (on) {
          setState(() => _grouped = on);
          saveGroupByPen(on);
        },
        short: _short,
      ),
    );
  }
}

bool _matches(Sow sow, String query) {
  final q = query.trim().toLowerCase();
  if (q.isEmpty) return true;
  return [sow.tagId, sow.looks, sow.pen].any((v) => v.toLowerCase().contains(q));
}

class _Body extends StatelessWidget {
  const _Body({
    required this.search,
    required this.query,
    required this.onQuery,
    required this.issuesOnly,
    required this.onIssuesOnly,
    required this.tab,
    required this.onTab,
    required this.onOpen,
    required this.penFilter,
    required this.onPenFilter,
    required this.grouped,
    required this.onGrouped,
    required this.short,
  });

  final TextEditingController search;
  final String query;
  final ValueChanged<String> onQuery;
  final bool issuesOnly;
  final ValueChanged<bool> onIssuesOnly;
  final _StatusTab tab;
  final ValueChanged<_StatusTab> onTab;
  final ValueChanged<String> onOpen;
  final String penFilter;
  final ValueChanged<String> onPenFilter;
  final bool grouped;
  final ValueChanged<bool> onGrouped;
  final ShortListModel short;

  @override
  Widget build(BuildContext context) {
    final home = context.watch<MyHomeController>();

    if (!home.initialised && home.status == MyHomeLoadStatus.loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (!home.initialised && home.status == MyHomeLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: _ErrorBox(
          message: home.error ?? context.t('couldNotLoadMyHome'),
          onRetry: home.load,
        ),
      );
    }

    // By tag / name, numbers counted. Same as the Owner's list and Web.
    final sows = [...home.sows]..sort(compareSowTags);
    final count = sows.length;
    // In Gestation / Awaiting Check / Lactating / Open — from her breeding
    // records (same as the Owner's Sow & Boar Management): bred and waiting
    // for her pregnancy check is its own group, so Open is only the sows
    // ready for breeding.
    final today = todayString();
    _StatusTab groupOf(Sow s) {
      final stage = sowStageOrSaved(
        [for (final b in home.breedings) if (b.sowId == s.id) b],
        today,
        savedInGestation: s.isInGestation,
      );
      if (stage == SowStage.awaiting) return _StatusTab.awaiting;
      return switch (sowStageGroupOf(stage)) {
        SowStageGroup.gestation => _StatusTab.inGestation,
        SowStageGroup.lactating => _StatusTab.lactating,
        SowStageGroup.open => _StatusTab.open,
      };
    }
    int countOf(_StatusTab g) => sows.where((s) => groupOf(s) == g).length;
    // Only the picked pen's sows (farms that record pens).
    final pens = farmPens(sows.map((s) => s.pen));
    // Each sow's last health check — "Health issues" and searching a sign
    // ("appetite"). Same as Web.
    final checks = context.watch<MySowConditionController?>()?.assessments ?? const <HealthAssessment>[];
    final last = {for (final s in sows) s.id: latestCheckOf(checks, s.id)};
    final q = query.trim().toLowerCase();
    final issueCount =
        sows.where((s) => (pens.isEmpty || inPen(s.pen, penFilter)) && hasHealthIssue(last[s.id])).length;
    final searched = sows
        .where((s) =>
            (_matches(s, query) || signsMatch(context, last[s.id], q)) &&
            (pens.isEmpty || inPen(s.pen, penFilter)) &&
            (!issuesOnly || hasHealthIssue(last[s.id])))
        .toList();
    // Her health badge beside her name when it explains why she's listed.
    Widget? healthOf(Sow s) {
      final a = last[s.id];
      return a != null && ((issuesOnly && hasHealthIssue(a)) || signsMatch(context, a, q))
          ? HealthBadgePill(riskLevel: a.riskLevel)
          : null;
    }
    final filtered = tab == _StatusTab.all ? searched : searched.where((s) => groupOf(s) == tab).toList();

    final careRecords =
        context.watch<MyVaccinationController?>()?.records ?? const <VaccinationRecord>[];

    // The same card as the Owner's list, from this caretaker's own data.
    Widget buildCard(Sow sow) => SowListCard(
          sow: sow,
          breedings: home.breedings,
          health: healthOf(sow),
          careRecords: careRecords,
          careController: context.read<MyVaccinationController?>(),
          // Her page has her full plan.
          onOpenFullPlan: () => onOpen(sow.id),
          onTap: () => onOpen(sow.id),
        );

    return RefreshIndicator(
      onRefresh: () => home.load(silent: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.zero,
        children: [
          _HeaderBand(count: count),
          Container(
            color: AppColors.white,
            // A little space under the header line, same as the Owner's page.
            padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
            child: Column(
              children: [
                SowStatCards(
                  inGestation: countOf(_StatusTab.inGestation),
                  awaiting: countOf(_StatusTab.awaiting),
                  lactating: countOf(_StatusTab.lactating),
                  open: countOf(_StatusTab.open),
                ),
                const SizedBox(height: 16),
                SearchWithHealthChip(
                  field: TextField(
                    controller: search,
                    onChanged: onQuery,
                    textInputAction: TextInputAction.search,
                    decoration: InputDecoration(
                      hintText: context.t('searchAssignedSowPlaceholder'),
                      prefixIcon: const Padding(
                        padding: EdgeInsets.all(12),
                        child: LucideIcon(Lucide.search, size: 18, color: AppColors.neutral400),
                      ),
                    ),
                  ),
                  chip: HealthIssuesChip(on: issuesOnly, count: issueCount, onChanged: onIssuesOnly),
                ),
                const SizedBox(height: 16),
                _StatusTabSwitch(tab: tab, onTab: onTab, countOf: (g) => g == _StatusTab.all ? count : countOf(g)),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 16,
                  runSpacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    if (pens.isNotEmpty) ...[
                      PenFilter(pens: [for (final s in sows) s.pen], value: penFilter, onChanged: onPenFilter),
                      GroupByPenSwitch(on: grouped, onChanged: onGrouped),
                    ],
                    // Short list: one row per sow, tap one for her card.
                    ShortListSwitch(on: short.on, onChanged: short.setOn),
                  ],
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (sows.isEmpty)
                  _EmptyBox(
                    icon: Lucide.piggyBank,
                    message: context.t('noSowsAssignedYetMessage'),
                  )
                else if (filtered.isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 48),
                    child: Center(
                      child: Text(
                        query.trim().isNotEmpty
                            ? context.t('noSowsFoundSearch')
                            : tab == _StatusTab.all
                                ? context.t('noSowsFoundSearch')
                                : tab == _StatusTab.inGestation
                                ? context.t('noSowsInGestationMessage')
                                : tab == _StatusTab.awaiting
                                ? context.t('noAwaitingSowsMessage')
                                : tab == _StatusTab.lactating
                                ? context.t('noLactatingSowsMessage')
                                : context.t('noOpenSowsMessage'),
                        style: const TextStyle(color: AppColors.neutral500),
                      ),
                    ),
                  )
                else ...[
                  if (short.on) ShortListTop(model: short, count: filtered.length),
                  // Grouped by pen (pens A–Z, "No pen" last) — or one list.
                  for (final g in grouped && pens.isNotEmpty
                      ? groupByPen(filtered, (s) => s.pen)
                      : [(pen: '\u0000', items: filtered)]) ...[
                    if (g.pen != '\u0000') PenGroupHeader(pen: g.pen, count: g.items.length),
                    for (final sow in g.items) ...[
                      if (short.on && short.openId != sow.id) ...[
                        SowShortRow(sow: sow, breedings: home.breedings, onOpen: () => short.toggle(sow.id)),
                        const SizedBox(height: 8),
                      ] else ...[
                        OpenCardIf(open: short.on, id: sow.id, onHide: short.close, child: buildCard(sow)),
                        const SizedBox(height: 12),
                      ],
                    ],
                  ],
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// The status tabs — the Owner's sow list row: All first, then each stage
/// with its count and coloured dot (scrolls sideways).
class _StatusTabSwitch extends StatelessWidget {
  const _StatusTabSwitch({required this.tab, required this.onTab, required this.countOf});

  final _StatusTab tab;
  final ValueChanged<_StatusTab> onTab;
  final int Function(_StatusTab) countOf;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: AppColors.neutral100,
        borderRadius: BorderRadius.circular(12),
      ),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            for (final (t, label, dot) in [
              (_StatusTab.all, context.t('sbFilterAll'), null),
              (_StatusTab.inGestation, context.t('inGestation'), AppColors.emerald500),
              (_StatusTab.awaiting, context.t('awaitingCheckGroup'), AppColors.amber500),
              (_StatusTab.lactating, context.t('lactatingSectionTitle'), AppColors.pink500),
              (_StatusTab.open, context.t('openStatus'), AppColors.blue500),
            ])
              SowFilterChip(
                key: switch (t) {
                  _StatusTab.all => const Key('caretakerSowTabAll'),
                  _StatusTab.inGestation => const Key('caretakerSowTabInGestation'),
                  _StatusTab.awaiting => const Key('caretakerSowTabAwaiting'),
                  _StatusTab.lactating => const Key('caretakerSowTabLactating'),
                  _StatusTab.open => const Key('caretakerSowTabOpen'),
                },
                label: label,
                count: countOf(t),
                dot: dot,
                active: tab == t,
                onTap: () => onTab(t),
              ),
          ],
        ),
      ),
    );
  }
}

/// Title + assigned-sow count — matches Owner's `SowManagementScreen`
/// `_HeaderBand` (white band, bottom border, 24/20/24/16 padding), minus the
/// Boars count/tab-switch and the Register control, which don't apply to a
/// Caretaker.
class _HeaderBand extends StatelessWidget {
  const _HeaderBand({required this.count});

  final int count;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('navSowManagement'),
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            count == 1
                ? context.t('assignedSowCountSingular', {'n': count})
                : context.t('assignedSowCountPlural', {'n': count}),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

class _EmptyBox extends StatelessWidget {
  const _EmptyBox({required this.icon, required this.message});

  final LucideGlyph icon;
  final String message;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 48),
      child: Column(
        children: [
          LucideIcon(icon, size: 64, color: AppColors.neutral300),
          const SizedBox(height: 16),
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
        ],
      ),
    );
  }
}

class _ErrorBox extends StatelessWidget {
  const _ErrorBox({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.red50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.red200),
      ),
      child: Column(
        children: [
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.red700),
          ),
          const SizedBox(height: 12),
          OutlinedButton(onPressed: onRetry, child: Text(context.t('tryAgain'))),
        ],
      ),
    );
  }
}
