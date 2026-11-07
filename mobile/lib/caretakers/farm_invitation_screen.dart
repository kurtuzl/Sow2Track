import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_exception.dart';
import '../shared/widgets/phone_scale.dart';
import '../core/app_colors.dart';
import '../core/errors.dart';
import '../i18n/t.dart';
import '../models/caretaker.dart';
import '../core/date_utils.dart';
import '../core/motion.dart';
import '../shared/widgets/green_header.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/my_caretaker_controller.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/farm_icon.dart';
import '../shared/widgets/health_icon.dart';
import '../auth/welcome_screens.dart';
import '../tour/guided_tour.dart';

enum _LoadStatus { loading, ready, error }

/// Opens the Farm Invitation as a modal bottom sheet — Issue 10. Replaces the
/// old full-page push; uses the same shared [showAppBottomSheet] pattern as
/// every other Caretaker form sheet in this app (e.g.
/// `caretaker_farrowing_result_sheet.dart`), so it looks and behaves like an
/// appropriately-sized invitation modal rather than a full page. Dismissing
/// it — back/close/tap-outside/swipe-down — only pops the sheet route; it
/// never calls accept/decline, so the invitation is always left pending
/// unless the caller explicitly taps Accept or Decline inside it.
Future<void> showFarmInvitationSheet(
  BuildContext context, {
  required String caretakerId,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    sheetAnimationStyle: sheetAnimation,
    backgroundColor: AppColors.white,
    clipBehavior: Clip.antiAlias,
    barrierColor: Colors.black.withValues(alpha: 0.4),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (sheetContext) => ConstrainedBox(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(sheetContext).size.height * 0.92,
      ),
      // The mockup's size on this phone (see PhoneScale.drawnFor).
      child: PhoneScale(
        drawnFor: 360,
        child: SingleChildScrollView(
          child: FarmInvitationScreen(caretakerId: caretakerId),
        ),
      ),
    ),
  );
}

/// Figma Make (mobile) `pages/FarmInvitationScreen.tsx`'s content — Issue 10:
/// rendered as the body of a modal bottom sheet (via [showFarmInvitationSheet]
/// above), never pushed as its own page. Takes only [caretakerId] and fetches
/// its own live state on open — the ONE SPECIFIC invitation a notification
/// referred to, never "whichever record `GET /me` would happen to pick",
/// which matters once a caretaker can have more than one pending invitation
/// open at once.
class FarmInvitationScreen extends StatefulWidget {
  const FarmInvitationScreen({super.key, required this.caretakerId});

  final String caretakerId;

  @override
  State<FarmInvitationScreen> createState() => _FarmInvitationScreenState();
}

class _FarmInvitationScreenState extends State<FarmInvitationScreen> {
  _LoadStatus _status = _LoadStatus.loading;
  String? _error;
  Caretaker? _caretaker;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _status = _LoadStatus.loading;
      _error = null;
    });
    try {
      final record = await context.read<MyCaretakerController>().fetchById(
        widget.caretakerId,
      );
      if (!mounted) return;
      setState(() {
        _caretaker = record;
        _status = _LoadStatus.ready;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = describeError(error);
        _status = _LoadStatus.error;
      });
    }
  }

  String _farmName(BuildContext context) {
    final name = _caretaker?.farmName;
    return (name != null && name.trim().isNotEmpty)
        ? name
        : context.t('unknownFarmFallback');
  }

  String _ownerName(BuildContext context) {
    final name = _caretaker?.ownerName;
    return (name != null && name.trim().isNotEmpty)
        ? name
        : context.t('invitedByFallback');
  }

  Future<void> _accept() async {
    setState(() => _busy = true);
    try {
      await context.read<MyCaretakerController>().acceptById(
        widget.caretakerId,
      );
      if (!mounted) return;
      // Close the sheet; "Welcome to the team" fills the screen, and "Go to
      // my Home" lands on the real (now active) Home under it.
      final farm = _farmName(context);
      final owner = _ownerName(context);
      final navigator = Navigator.of(context);
      // "Welcome to the team" leads to the tour itself (Continue / Skip):
      // Home mustn't open it by itself on top of that screen.
      phoneTourAsked(context);
      navigator.pop();
      navigator.push(
        MaterialPageRoute<void>(
          builder: (_) =>
              CaretakerJoinedScreen(farmName: farm, ownerName: owner),
        ),
      );
    } on ApiException catch (error) {
      if (!mounted) return;
      showSnack(context, describeError(error), isError: true);
      // A 409 here means the invitation is no longer pending (already
      // decided elsewhere) or the one-farm rule blocked it — either way,
      // reload the live state rather than assuming the action succeeded.
      if (error.statusCode == 409) {
        await _load();
        if (mounted) setState(() => _busy = false);
      } else {
        setState(() => _busy = false);
      }
    } catch (error) {
      if (mounted) {
        showSnack(context, describeError(error), isError: true);
        setState(() => _busy = false);
      }
    }
  }

  Future<void> _decline() async {
    final farm = _farmName(context);
    final confirmed = await showConfirmDialog(
      context,
      icon: Lucide.x,
      iconColor: AppColors.amber600,
      iconBackground: AppColors.amber100,
      title: context.tRead('declineInvitationTitle'),
      message: context.tRead('declineInvitationWarning', {'farm': farm}),
      confirmLabel: context.tRead('declineInvitationButton'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !mounted) return;

    setState(() => _busy = true);
    try {
      await context.read<MyCaretakerController>().declineById(
        widget.caretakerId,
      );
      if (!mounted) return;
      showSnack(context, context.t('invitationDeclinedMessage'));
      // Phase 12 — no sign-out: the caller already has a normal app shell
      // (CaretakerHomeScreen) underneath to return to (Option A).
      Navigator.of(context).maybePop();
    } on ApiException catch (error) {
      if (!mounted) return;
      showSnack(context, describeError(error), isError: true);
      if (error.statusCode == 409) {
        await _load();
        if (mounted) setState(() => _busy = false);
      } else {
        setState(() => _busy = false);
      }
    } catch (error) {
      if (mounted) {
        showSnack(context, describeError(error), isError: true);
        setState(() => _busy = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_status == _LoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (_status == _LoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.fromLTRB(20, 32, 20, 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              _error ?? context.t('couldNotLoadMyCaretakerStatus'),
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.red600),
            ),
            const SizedBox(height: 16),
            OutlinedButton(
              onPressed: _load,
              child: Text(context.t('tryAgain')),
            ),
          ],
        ),
      );
    }

    final caretaker = _caretaker!;
    if (caretaker.status != CaretakerStatus.pending) {
      // Stale — this specific invitation was already accepted or declined
      // (elsewhere, or by an earlier tap on the same notification) by the
      // time this screen resolved its live state. Never allow Accept/Decline
      // to run against it; just show the current state and a way back.
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
        child: _StaleInvitationView(caretaker: caretaker),
      );
    }

    final farm = _farmName(context);
    final owner = _ownerName(context);
    final ownerFirst = owner.trim().split(RegExp(r'\s+')).first;
    final sent = caretaker.invitedAt ?? caretaker.createdAt;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        _InviteHero(farm: farm, owner: owner, sent: sent),
        WelcomeTileCard(
          flat: true,
          green: context.t('wcCtAnytime'),
          greenTiles: [
            WelcomeTile(
              Lucide.clipboardCheck,
              context.t('joinedHeat'),
              context.t('wcCtHeat'),
            ),
            WelcomeTile(
              healthGlyph,
              context.t('healthPageTitle'),
              context.t('wcCtHealth'),
            ),
            WelcomeTile(
              Lucide.piggyBank,
              context.t('wcCtSowsTitle'),
              context.t('wcCtSows'),
            ),
          ],
          blue: context.t('wcCtGiven', {'name': ownerFirst}),
          blueTiles: [
            WelcomeTile(
              Lucide.syringe,
              context.t('navCare'),
              context.t('wcCtCare'),
            ),
            WelcomeTile(
              farmGlyph,
              context.t('joinedFarrow'),
              context.t('wcCtFarrow'),
            ),
            WelcomeTile(
              Lucide.squareCheckBig,
              context.t('navTasks'),
              context.t('wcCtTasks'),
            ),
          ],
        ),
        Padding(
          padding: EdgeInsets.fromLTRB(
            16,
            12,
            16,
            12 + MediaQuery.paddingOf(context).bottom,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                context.t('invNext', {'farm': farm, 'name': ownerFirst}),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12.5,
                  height: 1.45,
                  color: AppColors.neutral600,
                ),
              ),
              const SizedBox(height: 10),
              ElevatedButton(
                onPressed: _busy ? null : _accept,
                style: ElevatedButton.styleFrom(
                  minimumSize: const Size.fromHeight(50),
                  backgroundColor: AppColors.emerald600,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                child: _busy
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: AppColors.white,
                        ),
                      )
                    : Text(context.t('acceptInvitationButton')),
              ),
              TextButton(
                onPressed: _busy ? null : _decline,
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.neutral600,
                  minimumSize: const Size.fromHeight(40),
                ),
                child: Text(
                  context.t('declineInvitationButton'),
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// The invitation's green header: grab bar, close, farm, "Join Demo Farm?",
/// who invited you, and when.
/// "Ramon Dela Cruz invited you to help on Demo Farm as a caretaker." with the
/// owner's name and "caretaker" in bold, like the mockup (EN and TL).
TextSpan _invitedLine(BuildContext context, String owner, String farm) {
  const bold = TextStyle(fontWeight: FontWeight.w700, color: AppColors.white);
  final line = context.t('invInvitedLine', {'name': '\u0000', 'farm': farm});
  final spans = <InlineSpan>[];
  final parts = line.split('\u0000');
  for (var i = 0; i < parts.length; i++) {
    if (i > 0) spans.add(TextSpan(text: owner, style: bold));
    final words = parts[i].split('caretaker');
    for (var j = 0; j < words.length; j++) {
      if (j > 0) spans.add(const TextSpan(text: 'caretaker', style: bold));
      spans.add(TextSpan(text: words[j]));
    }
  }
  return TextSpan(children: spans);
}

class _InviteHero extends StatelessWidget {
  const _InviteHero({
    required this.farm,
    required this.owner,
    required this.sent,
  });

  final String farm;
  final String owner;
  final DateTime? sent;

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final now = DateTime.now();
    final today =
        sent != null &&
        sent!.year == now.year &&
        sent!.month == now.month &&
        sent!.day == now.day;
    return ClipRRect(
      borderRadius: BorderRadius.vertical(
        bottom: Radius.elliptical(width / 2, 16),
      ),
      child: DecoratedBox(
        decoration: const BoxDecoration(gradient: authHeaderGreen),
        child: Stack(
          children: [
            const Positioned.fill(child: GreenHeaderLeaves()),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 8, 18, 26),
              child: Column(
                children: [
                  Container(
                    width: 36,
                    height: 4,
                    decoration: BoxDecoration(
                      color: AppColors.white.withValues(alpha: 0.55),
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Align(
                    alignment: Alignment.centerRight,
                    child: Material(
                      color: AppColors.white.withValues(alpha: 0.18),
                      borderRadius: BorderRadius.circular(10),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(10),
                        onTap: () => Navigator.of(context).maybePop(),
                        child: const SizedBox(
                          width: 32,
                          height: 32,
                          child: Center(
                            child: LucideIcon(
                              Lucide.x,
                              size: 16,
                              color: AppColors.white,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                  Transform.translate(
                    offset: const Offset(0, -18),
                    child: Column(
                      children: [
                        Container(
                          width: 48,
                          height: 48,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: AppColors.white.withValues(alpha: 0.15),
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: AppColors.white.withValues(alpha: 0.35),
                              width: 1.5,
                            ),
                          ),
                          child: const LucideIcon(
                            farmGlyph,
                            size: 22,
                            color: AppColors.white,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          context.t('invJoinTitle', {'farm': farm}),
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 19,
                            fontWeight: FontWeight.w700,
                            color: AppColors.white,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              width: 24,
                              height: 24,
                              alignment: Alignment.center,
                              decoration: const BoxDecoration(
                                color: AppColors.white,
                                shape: BoxShape.circle,
                              ),
                              child: Text(
                                owner.isNotEmpty ? owner[0].toUpperCase() : 'F',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.emerald700,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Flexible(
                              child: Text.rich(
                                _invitedLine(context, owner, farm),
                                style: TextStyle(
                                  fontSize: 13,
                                  height: 1.4,
                                  color: AppColors.white.withValues(
                                    alpha: 0.92,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                        if (sent != null) ...[
                          const SizedBox(height: 6),
                          Text(
                            today
                                ? context.t('njSentToday')
                                : context.t('njSentOn', {
                                    'date': formatDate(sent!.toIso8601String()),
                                  }),
                            style: TextStyle(
                              fontSize: 11.5,
                              color: AppColors.white.withValues(alpha: 0.72),
                            ),
                          ),
                        ],
                      ],
                    ),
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

/// Phase 12 — shown instead of the Accept/Decline UI when this specific
/// invitation is no longer pending by the time its live state resolves (a
/// stale notification tap). Never re-runs accept/decline against it; just
/// states the current status and offers a way back to the app shell.
class _StaleInvitationView extends StatelessWidget {
  const _StaleInvitationView({required this.caretaker});

  final Caretaker caretaker;

  @override
  Widget build(BuildContext context) {
    final farm = (caretaker.farmName ?? '').trim().isNotEmpty
        ? caretaker.farmName!
        : context.t('unknownFarmFallback');
    final isActive = caretaker.status == CaretakerStatus.active;

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 16),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 64,
            height: 64,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: isActive ? AppColors.emerald100 : AppColors.neutral100,
              shape: BoxShape.circle,
            ),
            child: LucideIcon(
              isActive ? Lucide.userCheck : Lucide.mail,
              size: 32,
              color: isActive ? AppColors.emerald600 : AppColors.neutral400,
            ),
          ),
          const SizedBox(height: 20),
          Text(
            isActive
                ? context.t('invitationAcceptedTitle', {'farm': farm})
                : context.t('invitationAlreadyDeclinedTitle'),
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 20),
          OutlinedButton(
            onPressed: () => Navigator.of(context).maybePop(),
            child: Text(context.t('continueButton')),
          ),
        ],
      ),
    );
  }
}
