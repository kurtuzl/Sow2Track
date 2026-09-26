import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_exception.dart';
import '../core/app_colors.dart';
import '../core/errors.dart';
import '../i18n/t.dart';
import '../models/caretaker.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/my_caretaker_controller.dart';

enum _LoadStatus { loading, ready, error }

/// Figma Make (mobile) `pages/FarmInvitationScreen.tsx`. Phase 12 — pushed as
/// an ordinary route (from a `farmInvitation` notification tap, or from
/// [CaretakerRootScreen]'s notFound/error retry flow is NOT a caller of this
/// screen — only the notification center is), rather than being
/// [CaretakerRootScreen]'s entire `MaterialApp.home` for a pending caretaker
/// (see that file's Option A comment). Takes only [caretakerId] and fetches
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
  bool _accepted = false;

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
      final record =
          await context.read<MyCaretakerController>().fetchById(widget.caretakerId);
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
      await context.read<MyCaretakerController>().acceptById(widget.caretakerId);
      if (mounted) setState(() => _accepted = true);
    } on ApiException catch (error) {
      if (!mounted) return;
      showSnack(context, describeError(error), isError: true);
      // A 409 here means the invitation is no longer pending (already
      // decided elsewhere) or the one-farm rule blocked it — either way,
      // reload the live state rather than assuming the action succeeded.
      if (error.statusCode == 409) {
        await _load();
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
      icon: Icons.close,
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
      await context.read<MyCaretakerController>().declineById(widget.caretakerId);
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
    if (_accepted) return _AcceptedView(farmName: _farmName(context));

    if (_status == _LoadStatus.loading) {
      return Scaffold(
        appBar: AppBar(title: Text(context.t('farmInvitationTitle'))),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (_status == _LoadStatus.error) {
      return Scaffold(
        appBar: AppBar(title: Text(context.t('farmInvitationTitle'))),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  _error ?? context.t('couldNotLoadMyCaretakerStatus'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: AppColors.red600),
                ),
                const SizedBox(height: 16),
                OutlinedButton(onPressed: _load, child: Text(context.t('tryAgain'))),
              ],
            ),
          ),
        ),
      );
    }

    final caretaker = _caretaker!;
    if (caretaker.status != CaretakerStatus.pending) {
      // Stale — this specific invitation was already accepted or declined
      // (elsewhere, or by an earlier tap on the same notification) by the
      // time this screen resolved its live state. Never allow Accept/Decline
      // to run against it; just show the current state and a way back.
      return _StaleInvitationView(caretaker: caretaker);
    }

    final farm = _farmName(context);

    // Figma's header band is white with a bottom border, visually distinct
    // from the neutral-50 body below it, but both scroll together as one
    // unit (the prototype's outer wrapper is a single `overflow-y-auto`) —
    // hence one ListView with the header as its own full-bleed first child,
    // rather than a pinned/sticky app bar.
    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: AppBar(title: Text(context.t('farmInvitationTitle'))),
      body: SafeArea(
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.fromLTRB(24, 24, 24, 24),
              decoration: const BoxDecoration(
                color: AppColors.white,
                border: Border(bottom: BorderSide(color: AppColors.neutral100)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 64,
                    height: 64,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: AppColors.emerald100,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: const Icon(Icons.savings_outlined,
                        size: 32, color: AppColors.emerald600),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    context.t('farmInvitationTitle'),
                    style: const TextStyle(
                      fontSize: 24,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    context.t('farmInvitationSubtitle', {'farm': farm}),
                    style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _InfoCard(
                    children: [
                      _InfoRow(
                        label: context.t('invitedByLabel'),
                        value: _ownerName(context),
                        avatarInitial: _ownerName(context).isNotEmpty
                            ? _ownerName(context)[0].toUpperCase()
                            : 'F',
                      ),
                      const Divider(height: 24, color: AppColors.neutral100),
                      _InfoRow(
                        label: context.t('roleLabel'),
                        value: context.t('navCaretaker'),
                        valueIsBadge: true,
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  _InfoCard(
                    children: [
                      Text(
                        context.t('farmInvitationAccessTitle'),
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral500,
                          letterSpacing: 0.5,
                        ),
                      ),
                      const SizedBox(height: 12),
                      _AccessRow(
                        icon: Icons.savings_outlined,
                        label: context.t('accessAssignedSowsLabel'),
                        desc: context.t('accessAssignedSowsDesc'),
                      ),
                      _AccessRow(
                        icon: Icons.medical_services_outlined,
                        label: context.t('accessHealthAssessmentsLabel'),
                        desc: context.t('accessHealthAssessmentsDesc'),
                      ),
                      _AccessRow(
                        icon: Icons.checklist_outlined,
                        label: context.t('accessAssignedTasksLabel'),
                        desc: context.t('accessAssignedTasksDesc'),
                      ),
                      _AccessRow(
                        icon: Icons.check_box_outlined,
                        label: context.t('accessTaskCompletionLabel'),
                        desc: context.t('accessTaskCompletionDesc'),
                        showDivider: false,
                      ),
                    ],
                  ),
                  const SizedBox(height: 20),
                  ElevatedButton(
                    onPressed: _busy ? null : _accept,
                    style: ElevatedButton.styleFrom(
                      minimumSize: const Size.fromHeight(52),
                      backgroundColor: AppColors.emerald600,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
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
                  const SizedBox(height: 12),
                  OutlinedButton(
                    onPressed: _busy ? null : _decline,
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(52),
                      foregroundColor: AppColors.neutral600,
                      side: const BorderSide(color: AppColors.neutral300),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                    ),
                    child: Text(context.t('declineInvitationButton')),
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

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: AppBar(title: Text(context.t('farmInvitationTitle'))),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 72,
                height: 72,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: isActive ? AppColors.emerald100 : AppColors.neutral100,
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  isActive ? Icons.how_to_reg : Icons.mail_outline,
                  size: 36,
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
        ),
      ),
    );
  }
}

class _AcceptedView extends StatelessWidget {
  const _AcceptedView({required this.farmName});

  final String farmName;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: DecoratedBox(
        // Figma: `bg-gradient-to-b from-emerald-50 to-white`.
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [AppColors.emerald50, AppColors.white],
          ),
        ),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Container(
                  width: 80,
                  height: 80,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: AppColors.emerald100,
                    shape: BoxShape.circle,
                  ),
                  // Closest Material equivalent to lucide's `UserCheck`.
                  child: const Icon(Icons.how_to_reg,
                      size: 40, color: AppColors.emerald600),
                ),
                const SizedBox(height: 24),
                Text(
                  context.t('invitationAcceptedTitle', {'farm': farmName}),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral900,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  context.t('invitationAcceptedDesc'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
                ),
                const SizedBox(height: 32),
                // Figma constrains this button to `max-w-xs`, not full width.
                // Dismisses back to CaretakerRootScreen's shell, which by now
                // (MyCaretakerController.acceptById already reloaded it)
                // shows the real, active CaretakerHomeScreen underneath.
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 320),
                  child: SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: () => Navigator.of(context).maybePop(),
                      style: ElevatedButton.styleFrom(
                        minimumSize: const Size.fromHeight(52),
                        backgroundColor: AppColors.emerald600,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                      ),
                      child: Text(context.t('continueButton')),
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

class _InfoCard extends StatelessWidget {
  const _InfoCard({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
        ],
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.label,
    required this.value,
    this.valueIsBadge = false,
    this.avatarInitial,
  });

  final String label;
  final String value;
  final bool valueIsBadge;

  /// When set, renders a small emerald avatar circle with this initial
  /// before [value] (Figma's "Invited by" row).
  final String? avatarInitial;

  @override
  Widget build(BuildContext context) {
    Widget valueWidget;
    if (valueIsBadge) {
      valueWidget = Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
        decoration: BoxDecoration(
          color: AppColors.emerald50,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: AppColors.emerald200),
        ),
        child: Text(
          value,
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: AppColors.emerald700,
          ),
        ),
      );
    } else if (avatarInitial != null) {
      valueWidget = Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 28,
            height: 28,
            alignment: Alignment.center,
            decoration: const BoxDecoration(
              color: AppColors.emerald100,
              shape: BoxShape.circle,
            ),
            child: Text(
              avatarInitial!,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppColors.emerald700,
              ),
            ),
          ),
          const SizedBox(width: 8),
          Text(
            value,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
        ],
      );
    } else {
      valueWidget = Text(
        value,
        style: const TextStyle(
          fontSize: 14,
          fontWeight: FontWeight.w600,
          color: AppColors.neutral900,
        ),
      );
    }

    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: AppColors.neutral500,
            letterSpacing: 0.5,
          ),
        ),
        valueWidget,
      ],
    );
  }
}

class _AccessRow extends StatelessWidget {
  const _AccessRow({
    required this.icon,
    required this.label,
    required this.desc,
    this.showDivider = true,
  });

  final IconData icon;
  final String label;
  final String desc;
  final bool showDivider;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(bottom: showDivider ? 12 : 0),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Container(
            width: 36,
            height: 36,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: AppColors.emerald50,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 18, color: AppColors.emerald600),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral900,
                  ),
                ),
                Text(
                  desc,
                  style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                ),
              ],
            ),
          ),
          const Icon(Icons.chevron_right, size: 16, color: AppColors.neutral300),
        ],
      ),
    );
  }
}
