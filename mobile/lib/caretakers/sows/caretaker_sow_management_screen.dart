import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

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

enum _StatusTab { inGestation, awaiting, lactating, open }

class _CaretakerSowManagementScreenState extends State<CaretakerSowManagementScreen> with RouteAware {
  final _search = TextEditingController();
  String _query = '';
  _StatusTab _tab = _StatusTab.inGestation;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final isActive =
          context.read<MyCaretakerController>().record?.status == CaretakerStatus.active;
      if (!isActive) return;
      context.read<MyHomeController>().ensureLoaded();
      // For each card's "Next" care line — extra.
      final vax = context.read<MyVaccinationController?>();
      if (vax != null && !vax.initialised) vax.load().ignore();
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    caretakerRouteObserver.subscribe(this, ModalRoute.of(context)!);
  }

  @override
  void dispose() {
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
        tab: _tab,
        onTab: (t) => setState(() => _tab = t),
        onOpen: _openDetail,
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
    required this.tab,
    required this.onTab,
    required this.onOpen,
  });

  final TextEditingController search;
  final String query;
  final ValueChanged<String> onQuery;
  final _StatusTab tab;
  final ValueChanged<_StatusTab> onTab;
  final ValueChanged<String> onOpen;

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

    final sows = home.sows;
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
    final searched = sows.where((s) => _matches(s, query)).toList();
    final filtered = searched.where((s) => groupOf(s) == tab).toList();

    final careRecords =
        context.watch<MyVaccinationController?>()?.records ?? const <VaccinationRecord>[];

    // The same card as the Owner's list, from this caretaker's own data.
    Widget buildCard(Sow sow) => SowListCard(
          sow: sow,
          breedings: home.breedings,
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
                TextField(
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
                const SizedBox(height: 16),
                _StatusTabSwitch(tab: tab, onTab: onTab),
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
                else
                  for (final sow in filtered) ...[
                    buildCard(sow),
                    if (sow != filtered.last) const SizedBox(height: 12),
                  ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Status-filter tab switch for the Caretaker's assigned-sow list — same
/// pill-switch visual as Owner's Sows/Boars tab switch on
/// `SowManagementScreen` (neutral100 pill, active tab white + shadow), but
/// filtering by gestation status within the caretaker's own assigned sows
/// rather than switching between herds.
class _StatusTabSwitch extends StatelessWidget {
  const _StatusTabSwitch({required this.tab, required this.onTab});

  final _StatusTab tab;
  final ValueChanged<_StatusTab> onTab;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: AppColors.neutral100,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        children: [
          _StatusTabButton(
            label: context.t('inGestation'),
            active: tab == _StatusTab.inGestation,
            onTap: () => onTab(_StatusTab.inGestation),
          ),
          _StatusTabButton(
            key: const Key('caretakerSowTabAwaiting'),
            label: context.t('awaitingCheckGroup'),
            active: tab == _StatusTab.awaiting,
            onTap: () => onTab(_StatusTab.awaiting),
          ),
          _StatusTabButton(
            label: context.t('lactatingSectionTitle'),
            active: tab == _StatusTab.lactating,
            onTap: () => onTab(_StatusTab.lactating),
          ),
          _StatusTabButton(
            label: context.t('openStatus'),
            active: tab == _StatusTab.open,
            onTap: () => onTab(_StatusTab.open),
          ),
        ],
      ),
    );
  }
}

class _StatusTabButton extends StatelessWidget {
  const _StatusTabButton({
    super.key,
    required this.label,
    required this.active,
    required this.onTap,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;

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
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: active ? AppColors.neutral900 : AppColors.neutral500,
            ),
          ),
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
