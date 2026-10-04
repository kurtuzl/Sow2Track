import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/route_observer.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../models/sow.dart';
import '../../shared/widgets/section_header.dart';
import '../../state/caretaker_sows_controller.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_home_controller.dart';
import '../home/widgets/caretaker_app_bar.dart';
import '../home/widgets/caretaker_drawer.dart';
import '../widgets/not_joined_farm_view.dart';
import 'caretaker_sow_detail_screen.dart';
import 'widgets/caretaker_sow_list_card.dart';

enum _SowsTab { all, mine }

/// Phase 4 (Caretaker Access redesign) — the Caretaker's farm-wide sow
/// browsing experience, previously entirely missing (the audit confirmed
/// `GET /api/sows/mine` — assignment-scoped — was the only sow visibility
/// Caretaker Mobile had at all). Two tabs, each backed by the endpoint that
/// actually matches its own meaning:
///   All Sows         -> GET /api/sows/farm-visible (Phase 1), VIEW-gated by
///                        farm membership alone, independent of assignment.
///   My Assigned Sows  -> GET /api/sows/mine (unchanged meaning/endpoint),
///                        reusing [MyHomeController]'s already-loaded list
///                        rather than re-fetching or client-filtering the
///                        farm-wide list.
class CaretakerSowsScreen extends StatefulWidget {
  const CaretakerSowsScreen({super.key});

  @override
  State<CaretakerSowsScreen> createState() => _CaretakerSowsScreenState();
}

class _CaretakerSowsScreenState extends State<CaretakerSowsScreen> with RouteAware {
  _SowsTab _tab = _SowsTab.all;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final isActive =
          context.read<MyCaretakerController>().record?.status == CaretakerStatus.active;
      if (!isActive) return;
      context.read<CaretakerSowsController>().ensureLoaded();
      context.read<MyHomeController>().ensureLoaded();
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
    super.dispose();
  }

  // Fires when a route pushed on top of this screen (e.g. Sow Detail) is
  // popped back to it — refreshes the farm-visible list so data changed
  // while away (new breeding, permission change, assignment change) isn't
  // left stale. Pull-to-refresh on the list itself is unaffected.
  @override
  void didPopNext() {
    final isActive =
        context.read<MyCaretakerController>().record?.status == CaretakerStatus.active;
    if (!isActive) return;
    context.read<CaretakerSowsController>().load(silent: true);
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
        drawer: const CaretakerDrawer(current: CaretakerDestination.sows),
        body: NotJoinedFarmView(caretakerId: record?.id),
      );
    }

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.sows),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
            decoration: const BoxDecoration(
              color: AppColors.white,
              border: Border(bottom: BorderSide(color: AppColors.neutral200)),
            ),
            child: _TabSwitch(
              value: _tab,
              onChanged: (t) => setState(() => _tab = t),
            ),
          ),
          Expanded(
            child: _tab == _SowsTab.all
                ? _AllSowsTab(onOpen: _openDetail)
                : _MyAssignedSowsTab(onOpen: _openDetail),
          ),
        ],
      ),
    );
  }
}

/// A 2-segment pill row — same visual convention as
/// `CaretakerSowConditionScreen`'s own risk-filter chips (selected =
/// emerald600 fill + white text, unselected = white + neutral border).
class _TabSwitch extends StatelessWidget {
  const _TabSwitch({required this.value, required this.onChanged});

  final _SowsTab value;
  final ValueChanged<_SowsTab> onChanged;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: _TabChip(
            label: context.t('allSowsTabLabel'),
            selected: value == _SowsTab.all,
            onTap: () => onChanged(_SowsTab.all),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _TabChip(
            label: context.t('myAssignedSowsTabLabel'),
            selected: value == _SowsTab.mine,
            onTap: () => onChanged(_SowsTab.mine),
          ),
        ),
      ],
    );
  }
}

class _TabChip extends StatelessWidget {
  const _TabChip({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Container(
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          color: selected ? AppColors.emerald600 : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: selected ? AppColors.emerald600 : AppColors.neutral200),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: selected ? AppColors.white : AppColors.neutral600,
          ),
        ),
      ),
    );
  }
}

/// The active (not completed) breeding for [sowId], if any — used to enrich
/// a sow card with gestation day / expected farrowing date ONLY when that
/// data is actually available (the caretaker's own assigned sows, via the
/// existing assignment-scoped `GET /api/breedings/mine`). Never available
/// for another caretaker's sow or an unassigned one — the backend has no
/// farm-wide breeding-read endpoint for Caretakers, and this never invents
/// one.
Breeding? _activeBreedingForSow(MyHomeController home, String sowId) {
  for (final b in home.breedings) {
    if (b.sowId == sowId && !b.completed) return b;
  }
  return null;
}

class _AllSowsTab extends StatelessWidget {
  const _AllSowsTab({required this.onOpen});

  final ValueChanged<String> onOpen;

  @override
  Widget build(BuildContext context) {
    final c = context.watch<CaretakerSowsController>();
    final home = context.watch<MyHomeController>();

    if (!c.initialised && c.status == CaretakerSowsLoadStatus.loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (!c.initialised && c.status == CaretakerSowsLoadStatus.error) {
      return _ErrorBox(
        message: c.error ?? context.t('couldNotLoadSows'),
        onRetry: c.load,
      );
    }
    if (c.sows.isEmpty) {
      return _EmptyState(
        icon: Icons.savings_rounded,
        title: context.t('noActiveSowsFoundTitle'),
      );
    }

    // Grouping is based purely on assignment, never on gestation/status — a
    // gestating sow belongs in whichever section its assignment puts it in,
    // same as any other sow.
    final assigned = c.sows.where((s) => s.assignmentStatus == Sow.assignmentMine).toList();
    final notAssigned = c.sows.where((s) => s.assignmentStatus != Sow.assignmentMine).toList();

    Widget buildCard(Sow sow) {
      final breeding =
          sow.assignmentStatus == Sow.assignmentMine ? _activeBreedingForSow(home, sow.id) : null;
      return CaretakerSowListCard(
        sow: sow,
        assignmentStatus: sow.assignmentStatus,
        assignedToName: sow.assignedToName,
        gestationDay: breeding != null ? home.gestationDay(breeding) : null,
        expectedFarrowingDate: breeding?.expectedFarrowingDate,
        onTap: () => onOpen(sow.id),
      );
    }

    return RefreshIndicator(
      onRefresh: () => c.load(silent: true),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _SowSection(
            title: context.t('assignedSowsSectionTitle'),
            emptyMessage: context.t('noAssignedSowsInAllSowsMessage'),
            sows: assigned,
            buildCard: buildCard,
          ),
          const SizedBox(height: 24),
          _SowSection(
            title: context.t('notAssignedSowsSectionTitle'),
            emptyMessage: context.t('noUnassignedSowsMessage'),
            sows: notAssigned,
            buildCard: buildCard,
          ),
        ],
      ),
    );
  }
}

/// A labeled group within "All Sows" — always renders its header, and
/// either its cards or a compact empty message (never an empty header with
/// nothing underneath).
class _SowSection extends StatelessWidget {
  const _SowSection({
    required this.title,
    required this.emptyMessage,
    required this.sows,
    required this.buildCard,
  });

  final String title;
  final String emptyMessage;
  final List<Sow> sows;
  final Widget Function(Sow sow) buildCard;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader(title),
        const SizedBox(height: 12),
        if (sows.isEmpty)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.neutral100),
            ),
            child: Text(
              emptyMessage,
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
          )
        else
          for (final sow in sows) ...[
            buildCard(sow),
            if (sow != sows.last) const SizedBox(height: 12),
          ],
      ],
    );
  }
}

class _MyAssignedSowsTab extends StatelessWidget {
  const _MyAssignedSowsTab({required this.onOpen});

  final ValueChanged<String> onOpen;

  @override
  Widget build(BuildContext context) {
    final home = context.watch<MyHomeController>();

    if (!home.initialised && home.status == MyHomeLoadStatus.loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (!home.initialised && home.status == MyHomeLoadStatus.error) {
      return _ErrorBox(
        message: home.error ?? context.t('couldNotLoadMyHome'),
        onRetry: home.load,
      );
    }
    final sows = home.sows;
    if (sows.isEmpty) {
      return _EmptyState(
        icon: Icons.savings_rounded,
        title: context.t('noSowsAssignedTitle'),
        subtitle: context.t('noSowsAssignedDesc'),
      );
    }

    return RefreshIndicator(
      onRefresh: () => home.load(silent: true),
      child: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: sows.length,
        separatorBuilder: (_, _) => const SizedBox(height: 12),
        itemBuilder: (context, i) {
          final sow = sows[i];
          final breeding = _activeBreedingForSow(home, sow.id);
          return CaretakerSowListCard(
            sow: sow,
            // GET /api/sows/mine never sends assignmentStatus — every sow
            // here is "mine" by construction (see the card's own doc
            // comment for why this is an explicit param, not sow.assignmentStatus).
            assignmentStatus: Sow.assignmentMine,
            gestationDay: breeding != null ? home.gestationDay(breeding) : null,
            expectedFarrowingDate: breeding?.expectedFarrowingDate,
            onTap: () => onOpen(sow.id),
          );
        },
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.icon, required this.title, this.subtitle});

  final IconData icon;
  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 64, color: AppColors.neutral300),
            const SizedBox(height: 16),
            Text(
              title,
              textAlign: TextAlign.center,
              style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900),
            ),
            if (subtitle != null) ...[
              const SizedBox(height: 8),
              Text(
                subtitle!,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
              ),
            ],
          ],
        ),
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
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(message, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.red700)),
            const SizedBox(height: 12),
            OutlinedButton(onPressed: onRetry, child: Text(context.t('tryAgain'))),
          ],
        ),
      ),
    );
  }
}
