import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../home/widgets/gestation_lists.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../shared/widgets/farm_icon.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/manila_clock.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_home_controller.dart';
import '../farm_invitation_screen.dart';
import '../home/widgets/caretaker_hero.dart';

/// A caretaker who hasn't joined a farm yet still gets the app: every
/// caretaker page shows this instead of farm data (there's none to load —
/// it would 404). A pending invitation shows as "{farm} invited you" with
/// View Invitation; none yet shows "You haven't joined a farm yet" with
/// the email to give the owner (and Copy).
class NotJoinedFarmView extends StatelessWidget {
  const NotJoinedFarmView({super.key, this.caretakerId});

  /// Kept for the callers; the card reads the live record itself.
  final String? caretakerId;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(24),
      children: const [NotJoinedCard()],
    );
  }
}

/// Home before joining: the real Home layout — Welcome back, the three stat
/// cards (all 0), the four lists (all 0) and the empty state — with the
/// waiting / invitation card on top. Nothing to tap but the card.
class NotJoinedHomePreview extends StatelessWidget {
  const NotJoinedHomePreview({super.key});

  @override
  Widget build(BuildContext context) {
    final record = context.watch<MyCaretakerController>().record;
    final invited = record?.status == CaretakerStatus.pending;
    final farm = (record?.farmName ?? '').trim();
    return RefreshIndicator(
      onRefresh: () => context.read<MyCaretakerController>().refreshSilently(),
      child: ListView(
        key: const Key('notJoinedHomePreview'),
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.zero,
        children: [
          ManilaClock(
            builder: (_, now) => CaretakerHero(now: now, controller: context.read<MyHomeController>()),
          ),
          Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const NotJoinedCard(),
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(12)),
                  child: IntrinsicHeight(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Expanded(
                          child: GestationViewTab(
                              label: context.t('inGestation'), count: 0, dot: AppColors.emerald600, active: true, onTap: () {}),
                        ),
                        Expanded(
                          child: GestationViewTab(
                              label: context.t('awaitingCheckGroup'), count: 0, dot: AppColors.amber500, active: false, onTap: () {}),
                        ),
                        Expanded(
                          child: GestationViewTab(
                              label: context.t('needsRebreedingGroup'), count: 0, dot: AppColors.red500, active: false, onTap: () {}),
                        ),
                        Expanded(
                          child: GestationViewTab(
                              label: context.t('afterFarrowingPhase'), count: 0, dot: AppColors.pink500, active: false, onTap: () {}),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.symmetric(vertical: 40, horizontal: 16),
                  decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(16)),
                  child: Column(
                    children: [
                      const LucideIcon(Lucide.piggyBank, size: 64, color: AppColors.neutral300),
                      const SizedBox(height: 16),
                      Text(context.t('noGestationTitle'),
                          style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900)),
                      const SizedBox(height: 8),
                      Text(
                        invited && farm.isNotEmpty
                            ? context.t('njInviteEmpty', {'farm': farm})
                            : context.t('noGestationDesc'),
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
                      ),
                    ],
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

/// The card on top: "{farm} invited you" + View Invitation (pending), or
/// "You haven't joined a farm yet" + the email and Copy (none yet).
class NotJoinedCard extends StatelessWidget {
  const NotJoinedCard({super.key});

  @override
  Widget build(BuildContext context) {
    final record = context.watch<MyCaretakerController>().record;
    if (record != null && record.status == CaretakerStatus.pending) {
      return _InvitedCard(record: record);
    }
    return const _WaitingCard();
  }
}

class _InvitedCard extends StatelessWidget {
  const _InvitedCard({required this.record});

  final Caretaker record;

  @override
  Widget build(BuildContext context) {
    final farm = (record.farmName ?? '').trim().isNotEmpty ? record.farmName! : context.t('unknownFarmFallback');
    final owner = (record.ownerName ?? '').trim().isNotEmpty ? record.ownerName! : context.t('invitedByFallback');
    return Container(
      key: const Key('notJoinedInvitedCard'),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.emerald50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.emerald200, width: 2),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(12)),
                child: const LucideIcon(farmGlyph, size: 22, color: AppColors.emerald600),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(context.t('njInviteTitle', {'farm': farm}),
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.emerald800)),
                    const SizedBox(height: 2),
                    Text(context.t('njInviteFrom', {'name': owner}),
                        style: const TextStyle(fontSize: 13, color: AppColors.emerald700)),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          ElevatedButton(
            key: const Key('notJoinedViewInvitation'),
            onPressed: () => showFarmInvitationSheet(context, caretakerId: record.id),
            style: ElevatedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
            child: Text(context.t('viewInvitationButton')),
          ),
        ],
      ),
    );
  }
}

class _WaitingCard extends StatelessWidget {
  const _WaitingCard();

  @override
  Widget build(BuildContext context) {
    final email = context.watch<AuthController?>()?.user?.email ?? '';
    return Container(
      key: const Key('notJoinedWaitingCard'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.amber50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Padding(
                padding: EdgeInsets.only(top: 1),
                child: LucideIcon(Lucide.mail, size: 18, color: AppColors.amber700),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(context.t('njWaitingTitle'),
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.amber800)),
                    const SizedBox(height: 2),
                    Text(context.t('njWaitingDesc'),
                        style: const TextStyle(fontSize: 13, height: 1.45, color: AppColors.amber700)),
                  ],
                ),
              ),
            ],
          ),
          if (email.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.fromLTRB(12, 6, 6, 6),
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.amber200),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(email,
                        key: const Key('notJoinedEmail'),
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral900)),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton.icon(
                    key: const Key('notJoinedCopyEmail'),
                    onPressed: () async {
                      await Clipboard.setData(ClipboardData(text: email));
                      if (context.mounted) showSnack(context, context.tRead('njCopied'));
                    },
                    icon: const LucideIcon(Lucide.copy, size: 15, color: AppColors.emerald700),
                    label: Text(context.t('njCopy')),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(0, 36),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      foregroundColor: AppColors.emerald700,
                      backgroundColor: AppColors.emerald50,
                      side: const BorderSide(color: AppColors.emerald200),
                      textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
