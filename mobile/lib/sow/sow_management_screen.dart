import '../core/pens.dart';
import '../shared/widgets/pen_controls.dart';
import 'package:flutter/material.dart';
import '../core/sow_order.dart';
import '../shared/widgets/rise_in.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../models/health_assessment.dart';
import '../sow_condition/widgets/health_search.dart';
import '../state/health_assessment_controller.dart';

import '../core/app_colors.dart';
import '../core/boar_stats.dart';
import '../core/cycle_status.dart';
import '../core/gestation.dart' show lostReasonKeys;
import '../core/date_utils.dart';
import '../core/errors.dart';
import '../shared/widgets/delete_with_code_dialog.dart';
import '../core/vaccination_timeline.dart';
import '../i18n/t.dart';
import '../models/boar.dart';
import '../models/breeding.dart';
import '../shared/widgets/pig_icons.dart';
import '../models/notification.dart' show GestationFocusLaunch, HealthVaccinationLaunch;
import '../breeding/sheets/create_breeding_sheet.dart' show openCreateBreedingSheet;
import '../models/sow.dart';
import '../models/vaccination_record.dart';
import '../state/vaccination_controller.dart';
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/auth_controller.dart';
import '../state/boar_controller.dart';
import '../state/sow_controller.dart';
import 'sheets/add_boar_sheet.dart';
import 'sheets/add_sow_sheet.dart';
import 'sheets/edit_boar_sheet.dart';
import 'widgets/boar_list_card.dart';
import 'widgets/sow_list_card.dart';
import 'widgets/sow_short_row.dart';
import '../shared/widgets/short_list.dart';
import 'widgets/boar_short_row.dart';
import 'widgets/sow_stat_card.dart';
import '../shared/widgets/lucide_icons.dart';
import 'widgets/identification_fields.dart';
import '../shared/widgets/highlight_frame.dart';

/// Sow & Boar Management — Figma `pages/SowProfile.tsx`. A Sows / Boars tab
/// switch; each tab lists its herd from real data (`GET /api/sows`,
/// `GET /api/boars`, both owner-scoped, Owner-only on the backend). Tapping a
/// boar opens an in-page Boar Details view (matching the mobile Figma).
class SowManagementScreen extends StatefulWidget {
  const SowManagementScreen({super.key});

  @override
  State<SowManagementScreen> createState() => _SowManagementScreenState();
}

enum _Tab { sows, boars }

enum _StatusTab { all, inGestation, awaiting, lactating, open }

class _SowManagementScreenState extends State<SowManagementScreen> {
  final _search = TextEditingController();
  String _query = '';
  // "Health issues": only the sows whose last check has a problem. Same as Web.
  bool _issuesOnly = false;
  _Tab _tab = _Tab.sows;
  _StatusTab _statusTab = _StatusTab.all;
  String? _boarDetailId;
  // Pens: a Pen filter per tab and "Group by pen" (remembered on this
  // device). Same as Web.
  String _sowPen = '';
  String _boarPen = '';
  bool _grouped = true;
  // Short list: one row per sow, tap one for her card. Same as Web.
  final _short = ShortListModel('sows');
  final _shortBoars = ShortListModel('boars');

  @override
  void initState() {
    super.initState();
    _short.addListener(_shortChanged);
    _short.load();
    _shortBoars.addListener(_shortChanged);
    _shortBoars.load();
    loadGroupByPen().then((on) => mounted ? setState(() => _grouped = on) : null);
    loadPenFilter('sows').then((v) => mounted ? setState(() => _sowPen = v) : null);
    loadPenFilter('boars').then((v) => mounted ? setState(() => _boarPen = v) : null);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final sows = context.read<SowController>();
      if (!sows.initialised) sows.load();
      final boars = context.read<BoarController>();
      if (!boars.initialised) boars.load();
      // For each card's "Next" care line — extra.
      final vax = context.read<VaccinationController?>();
      if (vax != null && !vax.initialised) vax.load().ignore();
      // Each sow's last health check ("Health issues") — extra.
      final health = context.read<HealthAssessmentController?>();
      if (health != null && !health.initialised) health.load(silent: true).ignore();
    });
  }

  void _shortChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _short.removeListener(_shortChanged);
    _short.dispose();
    _shortBoars.removeListener(_shortChanged);
    _shortBoars.dispose();
    _search.dispose();
    super.dispose();
  }

  void _switchTab(_Tab tab) {
    if (_tab == tab) return;
    setState(() {
      _tab = tab;
      _query = '';
      _search.clear();
    });
  }

  // Registered: show them where they now are — a new sow is Open — each
  // outlined with "✓ Just added".
  Future<void> _register() async {
    final sowsTab = _tab == _Tab.sows;
    final ids = sowsTab ? await openAddSowSheet(context) : await openAddBoarSheet(context);
    if (!mounted || ids.isEmpty) return;
    setState(() {
      _query = '';
      _search.clear();
      if (sowsTab) _statusTab = _StatusTab.open;
    });
    JustDone.mark(ids.map(sowsTab ? JustDone.sow : JustDone.boar), context.tRead('flashJustAdded'));
  }

  Future<void> _refresh() async {
    await Future.wait([
      context.read<SowController>().load(silent: true),
      context.read<BoarController>().load(silent: true),
    ]);
  }

  void _setGrouped(bool on) {
    setState(() => _grouped = on);
    saveGroupByPen(on);
  }

  @override
  Widget build(BuildContext context) {
    if (_boarDetailId != null) {
      return _BoarDetailView(
        boarId: _boarDetailId!,
        onBack: () => setState(() => _boarDetailId = null),
      );
    }

    final sows = context.watch<SowController>();
    final boars = context.watch<BoarController>();

    return AppScaffold(
      currentRoute: '/sow',
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EdgeInsets.zero,
          children: [
            _HeaderBand(
              tab: _tab,
              sowCount: sows.activeSows.length,
              boarCount: boars.activeBoars.length,
              onTab: _switchTab,
              onRegister: _register,
            ),
            if (_tab == _Tab.sows)
              RiseIn(key: const ValueKey('sows'), child: _SowsSection(
                controller: sows,
                search: _search,
                query: _query,
                onQuery: (v) => setState(() => _query = v),
                issuesOnly: _issuesOnly,
                onIssuesOnly: (on) => setState(() => _issuesOnly = on),
                statusTab: _statusTab,
                onStatusTab: (t) => setState(() => _statusTab = t),
                penFilter: _sowPen,
                onPenFilter: (v) {
                  setState(() => _sowPen = v);
                  savePenFilter('sows', v);
                },
                grouped: _grouped,
                onGrouped: _setGrouped,
                short: _short,
              ))
            else
              RiseIn(key: const ValueKey('boars'), child: _BoarsSection(
                controller: boars,
                search: _search,
                query: _query,
                onQuery: (v) => setState(() => _query = v),
                onOpenBoar: (id) => setState(() => _boarDetailId = id),
                short: _shortBoars,
                farmUsesPens: farmPens(sows.activeSows.map((s) => s.pen)).isNotEmpty,
                penFilter: _boarPen,
                onPenFilter: (v) {
                  setState(() => _boarPen = v);
                  savePenFilter('boars', v);
                },
                grouped: _grouped,
                onGrouped: _setGrouped,
              )),
          ],
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Header band: title · count · Register button · Sows / Boars tab switch
// ─────────────────────────────────────────────────────────────────────────────

class _HeaderBand extends StatelessWidget {
  const _HeaderBand({
    required this.tab,
    required this.sowCount,
    required this.boarCount,
    required this.onTab,
    required this.onRegister,
  });

  final _Tab tab;
  final int sowCount;
  final int boarCount;
  final ValueChanged<_Tab> onTab;
  final VoidCallback onRegister;

  @override
  Widget build(BuildContext context) {
    final isOwner = context.watch<AuthController>().isOwner;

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
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t('navSowBoarManagement'),
                      style: const TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w700,
                        color: AppColors.neutral900,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '$sowCount ${sowCount == 1 ? context.t('sow') : context.t('sows')} · '
                      '$boarCount ${boarCount == 1 ? context.t('boar') : context.t('boars')}',
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ],
                ),
              ),
              if (isOwner) ...[
                const SizedBox(width: 12),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    minimumSize: Size.zero,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 10,
                    ),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    textStyle: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  onPressed: onRegister,
                  icon: const LucideIcon(Lucide.plus, size: 16),
                  label: Text(
                    tab == _Tab.sows
                        ? context.t('addSow')
                        : '${context.t('add')} ${context.t('boar')}',
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: AppColors.neutral100,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              children: [
                _TabButton(
                  label: context.t('sows'),
                  active: tab == _Tab.sows,
                  onTap: () => onTab(_Tab.sows),
                ),
                _TabButton(
                  label: context.t('boars'),
                  active: tab == _Tab.boars,
                  onTap: () => onTab(_Tab.boars),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _TabButton extends StatelessWidget {
  const _TabButton({
    required this.label,
    required this.active,
    required this.onTap,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;
  static const double fontSize = 14;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          alignment: Alignment.center,
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(
            color: active ? AppColors.white : Colors.transparent,
            borderRadius: BorderRadius.circular(8),
            boxShadow: active
                ? const [
                    BoxShadow(
                      color: Color(0x14000000),
                      blurRadius: 2,
                      offset: Offset(0, 1),
                    ),
                  ]
                : null,
          ),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: fontSize,
              fontWeight: FontWeight.w600,
              color: active ? AppColors.neutral900 : AppColors.neutral500,
            ),
          ),
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Sows tab
// ─────────────────────────────────────────────────────────────────────────────

class _SowsSection extends StatelessWidget {
  const _SowsSection({
    required this.controller,
    required this.search,
    required this.query,
    required this.onQuery,
    required this.issuesOnly,
    required this.onIssuesOnly,
    required this.statusTab,
    required this.onStatusTab,
    required this.penFilter,
    required this.onPenFilter,
    required this.grouped,
    required this.onGrouped,
    required this.short,
  });

  final SowController controller;
  final TextEditingController search;
  final String query;
  final ValueChanged<String> onQuery;
  final bool issuesOnly;
  final ValueChanged<bool> onIssuesOnly;
  final _StatusTab statusTab;
  final ValueChanged<_StatusTab> onStatusTab;
  final String penFilter;
  final ValueChanged<String> onPenFilter;
  final bool grouped;
  final ValueChanged<bool> onGrouped;
  final ShortListModel short;

  @override
  Widget build(BuildContext context) {
    final c = controller;

    if (!c.initialised && c.status == SowLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == SowLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: _ErrorBox(
          message: c.error ?? context.t('couldNotLoadSowsList'),
          onRetry: c.load,
        ),
      );
    }

    // In Gestation / Awaiting Check / Lactating / Open — from her breeding
    // records (a sow nursing her litter is Lactating; one bred and waiting
    // for her pregnancy check is Awaiting Check, not Open). Same as Web.
    final today = todayString();
    _StatusTab groupOf(Sow s) {
      final stage = sowStageOrSaved(
        [for (final b in c.breedings) if (b.sowId == s.id) b],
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
    // Only the picked pen's sows (farms that record pens).
    final pens = farmPens(c.activeSows.map((s) => s.pen));
    // By tag / name, numbers counted (001, 002 … 010; names A–Z). Same as Web.
    // Each sow's last health check — "Health issues" and searching a sign
    // ("appetite"). Same as Web.
    final checks = context.watch<HealthAssessmentController?>()?.assessments ?? const <HealthAssessment>[];
    final last = {for (final s in c.activeSows) s.id: latestCheckOf(checks, s.id)};
    final q = query.trim().toLowerCase();
    final byText = {for (final s in c.filterActive(query)) s.id};
    final issueCount = [
      for (final s in c.activeSows)
        if ((pens.isEmpty || inPen(s.pen, penFilter)) && hasHealthIssue(last[s.id])) s,
    ].length;
    final active = [
      for (final s in c.activeSows)
        if ((byText.contains(s.id) || signsMatch(context, last[s.id], q)) &&
            (pens.isEmpty || inPen(s.pen, penFilter)) &&
            (!issuesOnly || hasHealthIssue(last[s.id])))
          s,
    ]..sort(compareSowTags);
    // Her health badge beside her name when it explains why she's listed.
    Widget? healthOf(Sow s) {
      final a = last[s.id];
      return a != null && ((issuesOnly && hasHealthIssue(a)) || signsMatch(context, a, q))
          ? HealthBadgePill(riskLevel: a.riskLevel)
          : null;
    }
    final statusFiltered = statusTab == _StatusTab.all
        ? active
        : active.where((s) => groupOf(s) == statusTab).toList();
    int countOf(_StatusTab g) => active.where((s) => groupOf(s) == g).length;
    final archived = [...c.archivedSows]..sort(compareSowTags);
    final isOwner = context.watch<AuthController>().isOwner;
    final careRecords =
        context.watch<VaccinationController?>()?.records ?? const <VaccinationRecord>[];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          color: AppColors.white,
          padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
          child: Column(
            children: [
              // A records page — the work is on Breeding & Farrowing.
              Text(
                context.t('sbRecordsPurpose'),
                style: const TextStyle(fontSize: 13, height: 1.4, color: AppColors.neutral600),
              ),
              const SizedBox(height: 12),
              SearchWithHealthChip(
                field: TextField(
                  controller: search,
                  onChanged: onQuery,
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    // Short, so it fits beside Health issues (as the mockup).
                    hintText: context.t('searchAssignedSowPlaceholder'),
                    // Same size as the other search boxes (18).
                    prefixIcon: const Padding(
                      padding: EdgeInsets.all(12),
                      child: LucideIcon(
                        Lucide.search,
                        size: 18,
                        color: AppColors.neutral400,
                      ),
                    ),
                  ),
                ),
                chip: HealthIssuesChip(on: issuesOnly, count: issueCount, onChanged: onIssuesOnly),
              ),
              const SizedBox(height: 16),
              // The stage filter — the same segmented bar as Breeding &
              // Farrowing and Health. Same as Web.
              Container(
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(
                  color: AppColors.neutral100,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                  children: [
                    for (final (tab, label, dot) in [
                      (_StatusTab.all, context.t('sbFilterAll'), null),
                      (_StatusTab.inGestation, context.t('inGestation'), AppColors.emerald500),
                      (_StatusTab.awaiting, context.t('awaitingCheckGroup'), AppColors.amber500),
                      (_StatusTab.lactating, context.t('lactatingSectionTitle'), AppColors.pink500),
                      (_StatusTab.open, context.t('openStatus'), AppColors.blue500),
                    ])
                      SowFilterChip(
                        key: tab == _StatusTab.awaiting ? const Key('sowTabAwaiting') : null,
                        label: label,
                        count: tab == _StatusTab.all ? active.length : countOf(tab),
                        dot: dot,
                        active: statusTab == tab,
                        onTap: () => onStatusTab(tab),
                      ),
                  ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 16,
                runSpacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (pens.isNotEmpty) ...[
                    PenFilter(pens: [for (final s in c.activeSows) s.pen], value: penFilter, onChanged: onPenFilter),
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
              if (c.sows.isEmpty)
                _EmptyBox(
                  icon: Lucide.piggyBank,
                  title: context.t('noSowsRegisteredYet'),
                  message: context.t('registerFirstSowPrompt'),
                )
              else if (active.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 48),
                  child: Center(
                    child: Text(
                      context.t('noSowsFoundSearch'),
                      style: const TextStyle(color: AppColors.neutral500),
                    ),
                  ),
                )
              else if (statusFiltered.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 48),
                  child: Center(
                    child: Text(
                      query.trim().isNotEmpty || issuesOnly
                          ? context.t('noSowsFoundSearch')
                          : statusTab == _StatusTab.all
                          ? context.t('noSowsFoundSearch')
                          : statusTab == _StatusTab.inGestation
                          ? context.t('noSowsInGestationMessage')
                          : statusTab == _StatusTab.awaiting
                          ? context.t('noAwaitingSowsMessage')
                          : statusTab == _StatusTab.lactating
                          ? context.t('noLactatingSowsMessage')
                          : context.t('noOpenSowsMessage'),
                      style: const TextStyle(color: AppColors.neutral500),
                    ),
                  ),
                )
              else
                // Switching tabs: the new list rises in (core/motion.dart).
                RiseIn(
                  key: ValueKey(statusTab),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (short.on) ShortListTop(model: short, count: statusFiltered.length),
                      // Grouped by pen (pens A–Z, "No pen" last) — or one list.
                      for (final g in grouped && pens.isNotEmpty
                          ? groupByPen(statusFiltered, (s) => s.pen)
                          : [(pen: '\u0000', items: statusFiltered)]) ...[
                      if (g.pen != '\u0000') PenGroupHeader(pen: g.pen, count: g.items.length),
                      for (final (i, sow) in g.items.indexed)
                        RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        if (short.on && short.openId != sow.id) ...[
                          HighlightFrame(
                            markKey: JustDone.sow(sow.id),
                            child: SowShortRow(sow: sow, breedings: c.breedings, onOpen: () => short.toggle(sow.id)),
                          ),
                          const SizedBox(height: 8),
                        ] else ...[
                        OpenCardIf(
                          open: short.on,
                          id: sow.id,
                          onHide: short.close,
                          child: HighlightFrame(
                          markKey: JustDone.sow(sow.id),
                          child: SowListCard(
                            sow: sow,
                            breedings: c.breedings,
                            health: healthOf(sow),
                            careRecords: careRecords,
                            careController: context.read<VaccinationController?>(),
                            onOpenFullPlan: () => context.push('/care', extra: HealthVaccinationLaunch(sowId: sow.id)),
                            onTap: () => context.push('/sow/${sow.id}', extra: sow),
                            // Her status line's link: the work page (Open:
                            // New Breeding for her). Owner only.
                            onOpenWork: isOwner
                                ? (open) => open
                                      ? openCreateBreedingSheet(context, sowId: sow.id)
                                      : context.push('/', extra: GestationFocusLaunch(sowId: sow.id))
                                : null,
                          ),
                        ),
                        ),
                        const SizedBox(height: 12),
                        ],
                        ])),
                      ],
                    ],
                  ),
                ),
              if (isOwner && archived.isNotEmpty)
                _ArchivedSowsSection(controller: c, query: query),
            ],
          ),
        ),
      ],
    );
  }
}

class _ArchivedSowsSection extends StatefulWidget {
  const _ArchivedSowsSection({required this.controller, required this.query});

  final SowController controller;
  final String query;

  @override
  State<_ArchivedSowsSection> createState() => _ArchivedSowsSectionState();
}

class _ArchivedSowsSectionState extends State<_ArchivedSowsSection> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final all = widget.controller.archivedSows;
    final filtered = widget.controller.filterArchived(widget.query);

    return _ArchivedShell(
      label: context.t('archivedSowsCount', {'n': all.length}),
      expanded: _expanded,
      onToggle: () => setState(() => _expanded = !_expanded),
      emptyLabel: context.t('noArchivedSowsMatchSearch'),
      filteredCount: filtered.length,
      children: [
        for (final sow in filtered) ...[
          ArchivedSowCard(
            sow: sow,
            onTap: () => context.push('/sow/${sow.id}', extra: sow),
          ),
          const SizedBox(height: 12),
        ],
      ],
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Boars tab
// ─────────────────────────────────────────────────────────────────────────────

class _BoarsSection extends StatelessWidget {
  const _BoarsSection({
    required this.controller,
    required this.search,
    required this.query,
    required this.onQuery,
    required this.onOpenBoar,
    required this.short,
    required this.farmUsesPens,
    required this.penFilter,
    required this.onPenFilter,
    required this.grouped,
    required this.onGrouped,
  });

  final BoarController controller;
  final TextEditingController search;
  final String query;
  final ValueChanged<String> onQuery;
  final ValueChanged<String> onOpenBoar;
  final ShortListModel short;

  /// Some sow has a pen: Pen / Group by pen show even before any boar has one.
  final bool farmUsesPens;
  final String penFilter;
  final ValueChanged<String> onPenFilter;
  final bool grouped;
  final ValueChanged<bool> onGrouped;

  @override
  Widget build(BuildContext context) {
    final c = controller;

    if (!c.initialised && c.status == BoarLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == BoarLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: _ErrorBox(
          message: c.error ?? context.t('couldNotLoadBoarsList'),
          onRetry: c.load,
        ),
      );
    }

    final pens = farmPens(c.activeBoars.map((b) => b.pen));
    final showPens = pens.isNotEmpty || farmUsesPens;
    final active = [
      for (final b in c.filterActive(query))
        if (pens.isEmpty || inPen(b.pen, penFilter)) b,
    ]..sort((a, b) => compareTags(a.boarNumber, b.boarNumber));
    final archived = [...c.archivedBoars]..sort((a, b) => compareTags(a.boarNumber, b.boarNumber));
    final isOwner = context.watch<AuthController>().isOwner;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          color: AppColors.white,
          padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
          child: Column(
            children: [
              Align(
                alignment: Alignment.centerLeft,
                child: FractionallySizedBox(
                  widthFactor: 0.5,
                  child: SowStatCard(
                    icon: Lucide.piggyBank,
                    pig: PigIconKind.boar,
                    label: context.t('totalBoars'),
                    value: c.activeBoars.length,
                    caption: context.t('allActiveBoarsCaption'),
                    background: AppColors.emerald50,
                    border: AppColors.emerald200,
                    strong: AppColors.emerald700,
                    soft: AppColors.emerald600,
                  ),
                ),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: search,
                onChanged: onQuery,
                textInputAction: TextInputAction.search,
                decoration: InputDecoration(
                  hintText: context.t('searchBoarPlaceholder'),
                  // Same size as the other search boxes (18).
                  prefixIcon: const Padding(
                    padding: EdgeInsets.all(12),
                    child: LucideIcon(
                      Lucide.search,
                      size: 18,
                      color: AppColors.neutral400,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 16,
                runSpacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (showPens) ...[
                    PenFilter(
                      pens: [for (final b in c.activeBoars) b.pen],
                      value: penFilter,
                      onChanged: onPenFilter,
                      showWithoutPens: true,
                    ),
                    GroupByPenSwitch(on: grouped, onChanged: onGrouped),
                  ],
                  // Short list: one row per boar, tap one for his card.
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
              if (c.boars.isEmpty)
                _EmptyBox(
                  icon: Lucide.piggyBank,
                  title: context.t('noBoarsRegisteredYet'),
                  message: context.t('noBoarsRegisteredShort'),
                )
              else if (active.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 48),
                  child: Center(
                    child: Text(
                      context.t('noBoarsFoundSearch'),
                      style: const TextStyle(color: AppColors.neutral500),
                    ),
                  ),
                )
              else ...[
                if (short.on) ShortListTop(model: short, count: active.length, boars: true),
                for (final g in grouped && showPens
                    ? groupByPen(active, (b) => b.pen)
                    : [(pen: '\u0000', items: active)]) ...[
                  if (g.pen != '\u0000') PenGroupHeader(pen: g.pen, count: g.items.length),
                  for (final (i, boar) in g.items.indexed)
                    RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    if (short.on && short.openId != boar.id) ...[
                      HighlightFrame(
                        markKey: JustDone.boar(boar.id),
                        child: BoarShortRow(boar: boar, onOpen: () => short.toggle(boar.id)),
                      ),
                      const SizedBox(height: 8),
                    ] else ...[
                      OpenCardIf(
                        open: short.on,
                        id: boar.id,
                        onHide: short.close,
                        child: HighlightFrame(
                          markKey: JustDone.boar(boar.id),
                          child: BoarListCard(boar: boar, onTap: () => onOpenBoar(boar.id)),
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],
                    ])),
                ],
              ],
              if (isOwner && archived.isNotEmpty)
                _ArchivedBoarsSection(
                  controller: c,
                  query: query,
                  onOpenBoar: onOpenBoar,
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _ArchivedBoarsSection extends StatefulWidget {
  const _ArchivedBoarsSection({
    required this.controller,
    required this.query,
    required this.onOpenBoar,
  });

  final BoarController controller;
  final String query;
  final ValueChanged<String> onOpenBoar;

  @override
  State<_ArchivedBoarsSection> createState() => _ArchivedBoarsSectionState();
}

class _ArchivedBoarsSectionState extends State<_ArchivedBoarsSection> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final all = widget.controller.archivedBoars;
    final filtered = widget.controller.filterArchived(widget.query);

    return _ArchivedShell(
      label: context.t('archivedBoarsCount', {'n': all.length}),
      expanded: _expanded,
      onToggle: () => setState(() => _expanded = !_expanded),
      emptyLabel: context.t('noArchivedBoarsMatchSearch'),
      filteredCount: filtered.length,
      children: [
        for (final boar in filtered) ...[
          ArchivedBoarCard(boar: boar, onTap: () => widget.onOpenBoar(boar.id)),
          const SizedBox(height: 12),
        ],
      ],
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Boar Details — in-page view (mobile Figma `SowProfile` `view === "boar-detail"`)
// ─────────────────────────────────────────────────────────────────────────────

class _BoarDetailView extends StatelessWidget {
  const _BoarDetailView({required this.boarId, required this.onBack});

  final String boarId;
  final VoidCallback onBack;

  Future<void> _edit(BuildContext context, Boar boar) =>
      openEditBoarSheet(context, boar);

  Future<void> _archive(BuildContext context, Boar boar) async {
    final ok = await showConfirmDialog(
      context,
      icon: Lucide.archive,
      iconColor: AppColors.amber600,
      iconBackground: AppColors.amber100,
      title: context.tRead('archiveBoarTitle'),
      message: context.tRead('archiveBoarDescription'),
      confirmLabel: context.tRead('archive'),
      confirmColor: AppColors.amber500,
    );
    if (!ok || !context.mounted) return;
    try {
      await context.read<BoarController>().archiveBoar(boar.id);
      if (!context.mounted) return;
      showSnack(
        context,
        context.tRead('boarArchivedToast', {'tag': boar.boarNumber}),
      );
      onBack();
    } catch (error) {
      if (!context.mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _restore(BuildContext context, Boar boar) async {
    try {
      await context.read<BoarController>().restoreBoar(boar.id);
      if (!context.mounted) return;
      showSnack(
        context,
        context.tRead('boarRestoredToast', {'tag': boar.boarNumber}),
      );
    } catch (error) {
      if (!context.mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _delete(BuildContext context, Boar boar) async {
    // Used in breedings: the warning (they stay, with his number) and the
    // code. Never used: the simple "Are you sure?".
    final used = context.read<BoarController>().breedingsForBoar(boar.id).length;
    if (used > 0) {
      final choice = await showDeleteWithCodeDialog(
        context,
        title: context.tRead('deleteBoarUsedTitle', {'tag': boar.boarNumber}),
        intro: context.tRead('deleteBoarUsedIntro', {'n': used}),
        hint: context.tRead('deleteBoarUsedHint', {'tag': boar.boarNumber}),
        canArchiveInstead: !boar.archived,
      );
      if (!context.mounted) return;
      if (choice == DeleteChoice.archiveInstead) return _archive(context, boar);
      if (choice != DeleteChoice.delete) return;
      try {
        await context.read<BoarController>().deleteBoarWithRecords(boar.id);
        if (!context.mounted) return;
        showSnack(context, context.tRead('boarDeletedSuccess'));
        onBack();
      } catch (error) {
        if (!context.mounted) return;
        showSnack(context, describeError(error), isError: true);
      }
      return;
    }
    final ok = await showConfirmDialog(
      context,
      icon: Lucide.trash2,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('deleteBoarTitle'),
      message: context.tRead('deleteBoarLinkedRecordsWarning', {
        'boar': boar.boarNumber,
      }),
      confirmLabel: context.tRead('delete'),
      confirmColor: AppColors.red600,
    );
    if (!ok || !context.mounted) return;
    try {
      await context.read<BoarController>().deleteBoar(boar.id);
      if (!context.mounted) return;
      showSnack(context, context.tRead('boarDeletedSuccess'));
      onBack();
    } catch (error) {
      if (!context.mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<BoarController>();
    final boar = c.boarById(boarId);
    final isOwner = context.watch<AuthController>().isOwner;

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      body: SafeArea(
        child: boar == null
            ? _BoarDetailShell(
                onBack: onBack,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 64),
                  child: Center(child: Text(context.t('boarNotFoundShort'))),
                ),
              )
            : _BoarDetailBody(
                boar: boar,
                history: c.breedingsForBoar(boar.id),
                allBreedings: c.breedings,
                attemptCount: c.attemptCountFor(boar.id),
                isOwner: isOwner,
                onBack: onBack,
                onEdit: () => _edit(context, boar),
                onArchive: () => _archive(context, boar),
                onRestore: () => _restore(context, boar),
                onDelete: () => _delete(context, boar),
              ),
      ),
    );
  }
}

class _BoarDetailShell extends StatelessWidget {
  const _BoarDetailShell({required this.onBack, required this.child});

  final VoidCallback onBack;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: EdgeInsets.zero,
      children: [
        Container(
          color: AppColors.white,
          padding: const EdgeInsets.fromLTRB(24, 16, 24, 16),
          child: _BackButton(onBack: onBack),
        ),
        child,
      ],
    );
  }
}

class _BackButton extends StatelessWidget {
  const _BackButton({required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onBack,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const LucideIcon(Lucide.arrowLeft, size: 20, color: AppColors.neutral600),
            const SizedBox(width: 8),
            Text(
              context.t('back'),
              style: const TextStyle(color: AppColors.neutral600),
            ),
          ],
        ),
      ),
    );
  }
}

/// Chronological cycle number for [breeding] within its own sow's history
/// (Cycle #1 = that sow's first breeding, by [Breeding.breedingDate]) —
/// mirrors the Web Boar Details page's own `cycleNumberFor`, using *every*
/// breeding for that sow (not just the ones with this boar), so the number
/// shown here always matches what Web shows for the same record.
int _sowCycleNumber(List<Breeding> allBreedings, Breeding breeding) {
  final epoch = DateTime.fromMillisecondsSinceEpoch(0);
  final sowBreedings = allBreedings.where((b) => b.sowId == breeding.sowId).toList()
    ..sort((a, b) {
      final da = parseDate(a.breedingDate) ?? epoch;
      final db = parseDate(b.breedingDate) ?? epoch;
      return da.compareTo(db);
    });
  return sowBreedings.indexWhere((b) => b.id == breeding.id) + 1;
}

/// One sow's cluster of breeding records within a boar's Breeding History —
/// groups [_BoarDetailBody.history] by [Breeding.sowId] without reordering
/// anything: each entry keeps the same [Breeding] and the same
/// [_sowCycleNumber] it would be labeled with on Web, just bucketed by sow
/// for display.
class _BoarSowGroup {
  const _BoarSowGroup({
    required this.sowId,
    required this.sowNumber,
    required this.breed,
    required this.entries,
  });

  final String sowId;
  final String sowNumber;
  final String breed;
  final List<({Breeding breeding, int cycleNumber})> entries;
}

List<_BoarSowGroup> _groupBoarHistoryBySow(
  List<Breeding> history,
  List<Breeding> allBreedings,
) {
  final order = <String>[];
  final bySow = <String, List<({Breeding breeding, int cycleNumber})>>{};
  for (final breeding in history) {
    final entry = (
      breeding: breeding,
      cycleNumber: _sowCycleNumber(allBreedings, breeding),
    );
    final group = bySow.putIfAbsent(breeding.sowId, () {
      order.add(breeding.sowId);
      return [];
    });
    group.add(entry);
  }
  return [
    for (final sowId in order)
      _BoarSowGroup(
        sowId: sowId,
        sowNumber: bySow[sowId]!.first.breeding.sowNumber,
        breed: bySow[sowId]!.first.breeding.breed,
        entries: bySow[sowId]!,
      ),
  ];
}

class _BoarDetailBody extends StatefulWidget {
  const _BoarDetailBody({
    required this.boar,
    required this.history,
    required this.allBreedings,
    required this.attemptCount,
    required this.isOwner,
    required this.onBack,
    required this.onEdit,
    required this.onArchive,
    required this.onRestore,
    required this.onDelete,
  });

  final Boar boar;
  final List<Breeding> history;

  /// Every breeding this owner has recorded (not just this boar's) — needed
  /// to compute each record's per-sow [_sowCycleNumber], which must rank a
  /// sow's cycles across every boar she's bred with, not just this one.
  final List<Breeding> allBreedings;
  final int attemptCount;
  final bool isOwner;
  final VoidCallback onBack;
  final VoidCallback onEdit;
  final VoidCallback onArchive;
  final VoidCallback onRestore;
  final VoidCallback onDelete;

  @override
  State<_BoarDetailBody> createState() => _BoarDetailBodyState();
}

class _BoarDetailBodyState extends State<_BoarDetailBody> {
  // null = "All sows"; else one sow's breedings.
  String? _sowFilter;

  // The lines opened by tap.
  final Set<String> _open = {};

  @override
  Widget build(BuildContext context) {
    final boar = widget.boar;
    final history = widget.history;
    final isOwner = widget.isOwner;
    final stats = boarStatsOf(widget.allBreedings, boar.id);
    final today = todayString();

    final sowGroups = _groupBoarHistoryBySow(history, widget.allBreedings);
    final entries = [
      for (final g in sowGroups)
        if (_sowFilter == null || g.sowId == _sowFilter) ...g.entries,
    ];

    PopupMenuItem<String> item(String value, LucideGlyph icon, String label, {Color color = AppColors.neutral700}) =>
        PopupMenuItem<String>(
          value: value,
          child: Row(
            children: [
              LucideIcon(icon, size: 18, color: color),
              const SizedBox(width: 12),
              Text(label, style: TextStyle(color: color)),
            ],
          ),
        );

    return ListView(
      padding: EdgeInsets.zero,
      children: [
        // "← Boar details", Edit and ⋮ (Archive / Delete). Same as her Sow page.
        Container(
          padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
          decoration: const BoxDecoration(
            color: AppColors.white,
            border: Border(bottom: BorderSide(color: AppColors.neutral200)),
          ),
          child: Row(
            children: [
              IconButton(
                tooltip: context.t('back'),
                onPressed: widget.onBack,
                icon: const LucideIcon(Lucide.arrowLeft, size: 22, color: AppColors.neutral900),
              ),
              Expanded(
                child: Text(
                  context.t('boarDetailsTitle'),
                  style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                ),
              ),
              if (isOwner) ...[
                _BoarSquareButton(key: const Key('boarEdit'), icon: Lucide.pencil, onTap: widget.onEdit),
                const SizedBox(width: 6),
                PopupMenuButton<String>(
                  key: const Key('boarMoreMenu'),
                  tooltip: context.t('moreActions'),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  onSelected: (value) => switch (value) {
                    'archive' => widget.onArchive(),
                    'delete' => widget.onDelete(),
                    _ => null,
                  },
                  itemBuilder: (_) => [
                    if (!boar.archived) item('archive', Lucide.archive, context.tRead('archive')),
                    item('delete', Lucide.trash2, context.tRead('deleteBoarMenuItem'), color: AppColors.red600),
                  ],
                  child: const _BoarSquareButton(icon: Lucide.ellipsisVertical),
                ),
              ],
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                boar.boarNumber,
                style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700, color: AppColors.neutral900),
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    '${boar.breed.isEmpty ? '—' : boar.breed} · ${context.t('boarKindWord')}',
                    style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
                  ),
                  IdChip(
                    type: boar.idType,
                    looks: boar.looks,
                    pen: boar.pen,
                    boar: true,
                    onSet: isOwner ? widget.onEdit : null,
                  ),
                ],
              ),
              const SizedBox(height: 14),
              if (boar.archived) ...[
                Container(
                  padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
                  decoration: BoxDecoration(
                    color: AppColors.amber50,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.amber200),
                  ),
                  child: Row(
                    children: [
                      const LucideIcon(Lucide.archive, size: 16, color: AppColors.amber600),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          context.t('thisBoarIsArchived') +
                              (boar.archivedAt != null ? ' · ${context.fmtDate(boar.archivedAt!.toIso8601String())}' : ''),
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.amber900),
                        ),
                      ),
                      if (isOwner)
                        TextButton(
                          onPressed: widget.onRestore,
                          style: TextButton.styleFrom(
                            backgroundColor: AppColors.blue600,
                            foregroundColor: AppColors.white,
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          ),
                          child: Text(context.t('restore')),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
              ],
              // How he performs (core/boar_stats.dart — same rules as Web).
              Container(
                key: const Key('boarPerformance'),
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppColors.emerald300, width: 2),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      context.t('boarPerfLabel').toUpperCase(),
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.9, color: AppColors.neutral500),
                    ),
                    if (stats.attempts > 0) ...[
                      const SizedBox(height: 2),
                      Text(
                        stats.attempts == 1
                            ? context.t('boarPerfFromOne')
                            : context.t('boarPerfFrom', {'n': stats.attempts, 's': stats.sows}),
                        style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                      ),
                    ],
                    const SizedBox(height: 12),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: _PerfCell(
                            key: const Key('boarTook'),
                            label: context.t('boarTook'),
                            value: stats.decided > 0
                                ? context.t('boarTookValue', {'took': stats.took, 'total': stats.decided})
                                : context.t('boarNoneDecided'),
                            sub: stats.tookPct == null
                                ? null
                                : context.t('boarTookPct', {'pct': stats.tookPct!}) +
                                      (stats.lostLater > 0 ? ' · ${context.t('boarLostLater', {'n': stats.lostLater})}' : ''),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _PerfCell(
                            key: const Key('boarAvgBorn'),
                            label: context.t('boarAvgBornAlive'),
                            value: stats.avgBornAlive == null
                                ? context.t('boarNoLitters')
                                : context.t('boarPiglets', {
                                    'n': stats.avgBornAlive! == stats.avgBornAlive!.roundToDouble()
                                        ? stats.avgBornAlive!.round()
                                        : stats.avgBornAlive!,
                                  }),
                            sub: stats.avgBornAlive == null ? null : context.t('boarPerLitter'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: _PerfCell(
                            key: const Key('boarLastUsed'),
                            label: context.t('boarLastUsed'),
                            value: stats.lastUsed == null
                                ? context.t('boarNotUsedYet')
                                : context.fmtDate(stats.lastUsed!.date).replaceFirst(RegExp(r',? \d{4}$'), ''),
                            sub: stats.lastUsed == null ? null : context.t('boarWithSow', {'sow': stats.lastUsed!.sowNumber}),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _PerfCell(
                            key: const Key('boarWaiting'),
                            amber: stats.waiting.isNotEmpty,
                            label: context.t('boarWaitingNow'),
                            value: stats.waiting.isEmpty
                                ? context.t('boarNobodyWaiting')
                                : stats.waiting.length == 1
                                ? context.t('boarWaitingOne')
                                : context.t('boarWaitingMany', {'n': stats.waiting.length}),
                            sub: stats.waiting.isEmpty ? null : stats.waiting.join(', '),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              // His facts: Registered · Weight · Breedings.
              HighlightFrame(
                markKey: JustDone.boar(boar.id),
                child: Container(
                  key: const Key('boarFacts'),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppColors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.neutral200),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(child: _KV(label: context.t('factRegistered'), value: context.fmtDate(boar.registrationDate))),
                          Expanded(
                            child: _KV(
                              label: context.t('weight'),
                              value: boar.weight.isEmpty ? context.t('factNotAdded') : '${boar.weight} kg',
                            ),
                          ),
                          Expanded(child: _KV(label: context.t('factBreedings'), value: '${stats.attempts}')),
                        ],
                      ),
                      if (boar.notes.isNotEmpty) ...[
                        const SizedBox(height: 14),
                        const Divider(height: 1, color: AppColors.neutral100),
                        const SizedBox(height: 12),
                        _KV(label: context.t('notes'), value: boar.notes),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 14),
              // Breeding history: sow chips (side-scroll), one line per breeding.
              _Card(
                title: context.t('breedingHistory'),
                child: history.isEmpty
                    ? Text(
                        context.t('noBreedingRecordsForBoar'),
                        style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
                      )
                    : Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (sowGroups.length > 1) ...[
                            SingleChildScrollView(
                              scrollDirection: Axis.horizontal,
                              child: Row(
                                children: [
                                  _SowFilterChip(
                                    label: '${context.t('allSowsFilterLabel')} · ${sowGroups.length}',
                                    selected: _sowFilter == null,
                                    onTap: () => setState(() => _sowFilter = null),
                                  ),
                                  for (final group in sowGroups) ...[
                                    const SizedBox(width: 6),
                                    _SowFilterChip(
                                      label: group.sowNumber,
                                      selected: _sowFilter == group.sowId,
                                      onTap: () => setState(() => _sowFilter = group.sowId),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                            const SizedBox(height: 10),
                          ],
                          for (final e in entries) ...[
                            _BoarLine(
                              breeding: e.breeding,
                              status: cycleStatusOf(e.breeding, today),
                              open: _open.contains(e.breeding.id),
                              onTap: () => setState(() {
                                if (!_open.remove(e.breeding.id)) _open.add(e.breeding.id);
                              }),
                            ),
                            if (_open.contains(e.breeding.id)) ...[
                              const SizedBox(height: 6),
                              _BoarHistoryEntry(breeding: e.breeding, cycleNumber: e.cycleNumber, boarId: boar.id),
                            ],
                            const SizedBox(height: 8),
                          ],
                          Text(
                            context.t('boarLineHint'),
                            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                          ),
                        ],
                      ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// A 40×40 rounded button with a thin border (Edit, ⋮).
class _BoarSquareButton extends StatelessWidget {
  const _BoarSquareButton({super.key, required this.icon, this.onTap});

  final LucideGlyph icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final box = Container(
      width: 40,
      height: 40,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: LucideIcon(icon, size: 18, color: AppColors.neutral700),
    );
    if (onTap == null) return box;
    return InkWell(onTap: onTap, borderRadius: BorderRadius.circular(12), child: box);
  }
}

/// One box of "How he performs".
class _PerfCell extends StatelessWidget {
  const _PerfCell({super.key, required this.label, required this.value, this.sub, this.amber = false});

  final String label;
  final String value;
  final String? sub;
  final bool amber;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: amber ? AppColors.amber50 : AppColors.neutral50,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: amber ? AppColors.amber200 : AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
          const SizedBox(height: 2),
          Text(value, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral900)),
          if (sub != null) ...[
            const SizedBox(height: 2),
            Text(sub!, style: const TextStyle(fontSize: 12, color: AppColors.neutral600)),
          ],
        ],
      ),
    );
  }
}

/// One breeding with him: sow · when · one status. Tap to open it.
class _BoarLine extends StatelessWidget {
  const _BoarLine({required this.breeding, required this.status, required this.open, required this.onTap});

  final Breeding breeding;
  final CycleStatus status;
  final bool open;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final b = breeding;
    final when = (b.farrowingDate ?? '').isNotEmpty
        ? context.t('boarLineBredFarrowed', {'bred': context.fmtDate(b.breedingDate), 'farrowed': context.fmtDate(b.farrowingDate)})
        : !b.completed && b.pregnancyStatus != Breeding.statusUnsuccessful
        ? context.t('boarLineBredDue', {'bred': context.fmtDate(b.breedingDate), 'due': context.fmtDate(b.expectedFarrowingDate)})
        : context.t('boarLineBred', {'bred': context.fmtDate(b.breedingDate)});
    return InkWell(
      key: Key('boarLine-${b.id}'),
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: open ? AppColors.neutral300 : AppColors.neutral100),
        ),
        child: Wrap(
          spacing: 8,
          runSpacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(b.sowNumber, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.neutral900)),
            Text(when, style: const TextStyle(fontSize: 13, color: AppColors.neutral600)),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
              decoration: BoxDecoration(color: status.background, borderRadius: BorderRadius.circular(999)),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(width: 7, height: 7, decoration: BoxDecoration(color: status.dot, shape: BoxShape.circle)),
                  const SizedBox(width: 6),
                  Text(
                    context.t(status.key),
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: status.foreground),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}



/// Days elapsed since [b.breedingDate], clamped to 0 — same computation as
/// `SowController.gestationDay`, duplicated here since this card has no
/// dependency on a sow-scoped controller.
int _boarEntryGestationDay(Breeding b) {
  final start = parseDate(b.breedingDate);
  if (start == null) return 0;
  final days = calendarDaysBetween(start, nowInManila());
  return days < 0 ? 0 : days;
}

/// 0–100 — same computation as `SowController.progressPercent`.
int _boarEntryGestationProgress(Breeding b) {
  if (b.gestationDays <= 0) return 0;
  final pct = (_boarEntryGestationDay(b) / b.gestationDays * 100).round();
  if (pct < 0) return 0;
  return pct > 100 ? 100 : pct;
}

class _BoarHistoryEntry extends StatelessWidget {
  const _BoarHistoryEntry({
    required this.breeding,
    required this.cycleNumber,
    required this.boarId,
  });

  final Breeding breeding;

  /// This breeding's per-sow cycle number — see [_sowCycleNumber].
  final int cycleNumber;

  /// The boar whose Breeding History this card is shown in — used only to
  /// pick which [Breeding.breedingAttempts] belong to this boar.
  final String boarId;

  @override
  Widget build(BuildContext context) {
    final b = breeding;
    final isActive = !b.completed;
    final day = _boarEntryGestationDay(b);
    final progress = _boarEntryGestationProgress(b);

    final thisBoarAttempts =
        b.breedingAttempts.where((a) => a.boarId == boarId).toList();
    final displayAttempts = thisBoarAttempts.isNotEmpty
        ? thisBoarAttempts
        : b.boarId == boarId
            ? [
                BreedingAttempt(
                  date: b.breedingDate,
                  boarId: boarId,
                  result: b.pregnancyStatus,
                ),
              ]
            : const <BreedingAttempt>[];

    final ({String label, Color fg, Color bg}) badge = !isActive
        ? (
            label: context.t('farrowed'),
            fg: AppColors.teal700,
            bg: AppColors.teal50,
          )
        : switch (b.pregnancyStatus) {
            Breeding.statusPending => (
                label: context.t('pendingConfirmation'),
                fg: AppColors.amber700,
                bg: AppColors.amber50,
              ),
            Breeding.statusUnsuccessful => (
                label: context.t('unsuccessful'),
                fg: AppColors.red700,
                bg: AppColors.red50,
              ),
            _ => (
                label: context.t('inGestation'),
                fg: AppColors.emerald700,
                bg: AppColors.emerald50,
              ),
          };

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: isActive ? AppColors.white : AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isActive ? AppColors.neutral200 : AppColors.neutral100,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Cycle header — the sow's own name/breed lives in the section
          // header above (see _BoarSowGroupHeader), not here, so it isn't
          // repeated on every card.
          Row(
            children: [
              Expanded(
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      context.t('cycleNumber', {'n': cycleNumber}),
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    if (displayAttempts.isNotEmpty)
                      Text(
                        ' · ${context.t(displayAttempts.length == 1 ? 'attemptCountInlineOne' : 'attemptCountInlineMany', {
                              'n': displayAttempts.length,
                            })}',
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral400,
                        ),
                      ),
                  ],
                ),
              ),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: badge.bg,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  badge.label,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w500,
                    color: badge.fg,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: _KV(
                  label: context.t('breedingDate'),
                  value: context.fmtDate(b.breedingDate),
                ),
              ),
              Expanded(
                child: _KV(
                  label: context.t('expectedFarrowingLabel'),
                  value: context.fmtDate(b.expectedFarrowingDate),
                ),
              ),
            ],
          ),
          if (!isActive) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: _KV(
                    label: context.t('actualFarrowingLabel'),
                    value: b.farrowingDate != null
                        ? context.fmtDate(b.farrowingDate)
                        : '—',
                  ),
                ),
                Expanded(
                  child: _KV(
                    label: context.t('totalBorn'),
                    value: b.totalBorn?.toString() ?? '—',
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: _KV(
                    label: context.t('bornAlive'),
                    value: b.bornAlive?.toString() ?? '—',
                    valueColor: AppColors.emerald700,
                  ),
                ),
                Expanded(
                  child: _KV(
                    label: context.t('stillborn'),
                    value: '${b.stillborn ?? 0}',
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: _KV(
                    label: context.t('mummified'),
                    value: '${b.mummified ?? 0}',
                  ),
                ),
                const Expanded(child: SizedBox.shrink()),
              ],
            ),
          ],
          if (isActive && b.pregnancyStatus == Breeding.statusConfirmed) ...[
            const SizedBox(height: 10),
            _BoarGestationProgress(day: day, total: b.gestationDays, percent: progress),
          ],
          // Breeding attempts — indented as a secondary detail beneath the
          // cycle's own fields above, rather than another bordered card.
          if (displayAttempts.isNotEmpty) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.only(left: 12),
              decoration: const BoxDecoration(
                border: Border(
                  left: BorderSide(color: AppColors.neutral200, width: 2),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.t('breedingAttemptsWithCount', {
                      'n': displayAttempts.length,
                    }),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral500,
                    ),
                  ),
                  const SizedBox(height: 6),
                  for (var i = 0; i < displayAttempts.length; i++) ...[
                    if (i != 0) const SizedBox(height: 6),
                    _BoarAttemptRow(index: i + 1, attempt: displayAttempts[i]),
                  ],
                ],
              ),
            ),
          ],
          if ((isActive ? b.notes : (b.farrowingNotes ?? '')).trim().isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Divider(height: 1, color: AppColors.neutral100),
                  const SizedBox(height: 8),
                  Text(
                    context.t('notes'),
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral500,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    isActive ? b.notes : (b.farrowingNotes ?? ''),
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.neutral700,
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

/// Compact gestation-progress bar for a [_BoarHistoryEntry] — same visual
/// treatment as `ReproductiveHistory`'s own progress bar (Sow Details).
class _BoarGestationProgress extends StatelessWidget {
  const _BoarGestationProgress({
    required this.day,
    required this.total,
    required this.percent,
  });

  final int day;
  final int total;
  final int percent;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                context.t('dayXofY', {'day': day, 'total': total}),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
              ),
            ),
            Text(
              '$percent%',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppColors.emerald600,
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        ClipRRect(
          borderRadius: BorderRadius.circular(999),
          child: LinearProgressIndicator(
            value: (percent / 100).clamp(0, 1).toDouble(),
            minHeight: 6,
            backgroundColor: AppColors.neutral200,
            valueColor: const AlwaysStoppedAnimation<Color>(AppColors.emerald600),
          ),
        ),
      ],
    );
  }
}

/// One breeding-attempt row inside the indented attempts block. Mirrors
/// `ReproductiveHistory`'s own `_AttemptRow`, minus the boar-label suffix
/// (redundant here — the card is already scoped to one boar).
class _BoarAttemptRow extends StatelessWidget {
  const _BoarAttemptRow({required this.index, required this.attempt});

  final int index;
  final BreedingAttempt attempt;

  @override
  Widget build(BuildContext context) {
    LucideGlyph icon;
    Color color;
    switch (attempt.result) {
      case Breeding.statusConfirmed:
        icon = Lucide.circleCheck;
        color = AppColors.emerald600;
      case Breeding.statusUnsuccessful:
        icon = Lucide.circleX;
        color = AppColors.red500;
      default:
        icon = Lucide.clock;
        color = AppColors.amber500;
    }
    // "Not pregnant" (never took) is different from "Pregnancy lost" (she
    // was pregnant): when, and why. Same words as her Sow page.
    final lost = attempt.lostDate;
    final result = switch (attempt.result) {
      Breeding.statusConfirmed => context.t('attemptPregnant'),
      Breeding.statusUnsuccessful when lost != null && lost.isNotEmpty =>
        context.t('attemptLost', {
              'day': vaxDaysBetween(attempt.date, lost),
              'date': context.fmtDate(lost),
              'reason': context.t(lostReasonKeys[attempt.lostReason ?? 'other'] ?? 'lostReasonOther'),
            }) +
            ((attempt.lostNote ?? '').isEmpty ? '' : ' — ${attempt.lostNote}'),
      Breeding.statusUnsuccessful => context.t(
        attempt.reason == 'heat-seen' ? 'attemptNotPregnantHeat' : 'attemptNotPregnant',
      ),
      _ => attempt.result.isEmpty ? '' : context.t('attemptWaiting'),
    };

    return Row(
      children: [
        LucideIcon(icon, size: 14, color: color),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            context.t('attemptLabel', {
              'n': index,
              'date': context.fmtDate(attempt.date),
            }),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
          ),
        ),
        const SizedBox(width: 8),
        Text(
          result,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: color,
          ),
        ),
      ],
    );
  }
}

/// One "All Sows" / per-sow pill in the Breeding History sow filter. Mirrors
/// the active/inactive pill styling used elsewhere (e.g. category filters).
class _SowFilterChip extends StatelessWidget {
  const _SowFilterChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: selected ? AppColors.emerald600 : AppColors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: selected ? AppColors.emerald600 : AppColors.neutral200,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w500,
            color: selected ? AppColors.white : AppColors.neutral600,
          ),
        ),
      ),
    );
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// Shared bits
// ─────────────────────────────────────────────────────────────────────────────

class _Card extends StatelessWidget {
  const _Card({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 16),
          child,
        ],
      ),
    );
  }
}

class _KV extends StatelessWidget {
  const _KV({required this.label, required this.value, this.valueColor});

  final String label;
  final String value;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        if (value.isNotEmpty) ...[
          const SizedBox(height: 2),
          Text(
            value,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: valueColor ?? AppColors.neutral900,
            ),
          ),
        ],
      ],
    );
  }
}

class _ArchivedShell extends StatelessWidget {
  const _ArchivedShell({
    required this.label,
    required this.expanded,
    required this.onToggle,
    required this.emptyLabel,
    required this.filteredCount,
    required this.children,
  });

  final String label;
  final bool expanded;
  final VoidCallback onToggle;
  final String emptyLabel;
  final int filteredCount;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 4),
        InkWell(
          onTap: onToggle,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              children: [
                const LucideIcon(
                  Lucide.archive,
                  size: 16,
                  color: AppColors.neutral500,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    label,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral500,
                    ),
                  ),
                ),
                Text(
                  expanded ? context.t('hide') : context.t('show'),
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral500,
                  ),
                ),
              ],
            ),
          ),
        ),
        if (expanded) ...[
          const SizedBox(height: 8),
          if (filteredCount == 0)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 24),
              child: Center(
                child: Text(
                  emptyLabel,
                  style: const TextStyle(color: AppColors.neutral500),
                ),
              ),
            )
          else
            ...children,
        ],
      ],
    );
  }
}

class _EmptyBox extends StatelessWidget {
  const _EmptyBox({
    required this.icon,
    required this.title,
    required this.message,
  });

  final LucideGlyph icon;
  final String title;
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
            title,
            style: const TextStyle(
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 8),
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
          OutlinedButton(
            onPressed: onRetry,
            child: Text(context.t('tryAgain')),
          ),
        ],
      ),
    );
  }
}

/// A small grey filter chip with a count (and a stage dot). Same as Web's.
/// One status tab (label, count, coloured dot) — the Owner's sow list and
/// the Caretaker's Farm Sows.
class SowFilterChip extends StatelessWidget {
  const SowFilterChip({
    super.key,
    required this.label,
    required this.count,
    required this.dot,
    required this.active,
    required this.onTap,
  });

  final String label;
  final int count;
  final Color? dot;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    // One tab of the segmented bar — the same as Health's.
    return Padding(
      padding: const EdgeInsets.only(right: 4),
      child: Material(
        color: active ? AppColors.white : Colors.transparent,
        borderRadius: BorderRadius.circular(10),
        elevation: active ? 1 : 0,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(10),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (dot != null) ...[
                  Container(width: 8, height: 8, decoration: BoxDecoration(color: dot, shape: BoxShape.circle)),
                  const SizedBox(width: 6),
                ],
                Text(
                  '$label ($count)',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: active ? AppColors.neutral900 : AppColors.neutral500,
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
