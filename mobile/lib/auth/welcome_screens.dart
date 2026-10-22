import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../shared/widgets/app_logo.dart';
import '../shared/widgets/auth_scaffold.dart';
import '../shared/widgets/farm_icon.dart';
import '../shared/widgets/health_icon.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/pig_icons.dart';
import '../shared/widgets/role_selector.dart';
import '../shared/widgets/snack.dart';
import '../shared/widgets/verify_email_banner.dart';
import '../state/auth_controller.dart';
import '../state/farm_controller.dart';

/// First name for the welcome titles ("Juan" from "Juan Dela Cruz").
String welcomeFirstName(BuildContext context) {
  final auth = context.watch<AuthController>();
  final name = (auth.user?.displayName?.trim().isNotEmpty ?? false)
      ? auth.user!.displayName!.trim()
      : (auth.profile?.displayName.trim() ?? '');
  return name.isEmpty ? '' : name.split(RegExp(r'\s+')).first;
}

/// Right after signing up on this phone: Verify email, then (Owner) "Your
/// farm is ready". [onDone] gets where to go next ('/sow' for "Add my
/// first sow"), or null for Home.
class FirstRunScreen extends StatefulWidget {
  const FirstRunScreen({super.key, required this.isOwner, required this.onDone});

  final bool isOwner;
  final void Function(String? route) onDone;

  @override
  State<FirstRunScreen> createState() => _FirstRunScreenState();
}

class _FirstRunScreenState extends State<FirstRunScreen> {
  bool _verifyDone = false;

  @override
  void initState() {
    super.initState();
    // The farm is made during sign-up, maybe after the first farm load ran:
    // read it again so "Your farm is ready" shows the name they typed.
    if (widget.isOwner) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) context.read<FarmController?>()?.load(silent: true);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    final needsVerify = !_verifyDone && user != null && !user.emailVerified;
    if (needsVerify) {
      return VerifyEmailScreen(
        role: widget.isOwner ? SignUpRole.owner : SignUpRole.caretaker,
        onContinue: () {
          if (widget.isOwner) {
            setState(() => _verifyDone = true);
          } else {
            widget.onDone(null);
          }
        },
      );
    }
    if (!widget.isOwner) {
      // Nothing more for a caretaker — straight to their (waiting) Home.
      WidgetsBinding.instance.addPostFrameCallback((_) => widget.onDone(null));
      return const Scaffold(backgroundColor: AppColors.white);
    }
    return OwnerWelcomeScreen(
      onAddSow: () => widget.onDone('/sow'),
      onLater: () => widget.onDone(null),
    );
  }
}

/// "Check your inbox" — the link was sent at sign-up. Same card as Web's
/// "Check your email".
class VerifyEmailScreen extends StatefulWidget {
  const VerifyEmailScreen({super.key, required this.role, required this.onContinue});

  final SignUpRole role;
  final VoidCallback onContinue;

  @override
  State<VerifyEmailScreen> createState() => _VerifyEmailScreenState();
}

class _VerifyEmailScreenState extends State<VerifyEmailScreen> {
  static const _cooldown = 60;

  /// Sign-up just sent one — wait before sending another.
  int _wait = _cooldown;
  Timer? _timer;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _tick();
  }

  void _tick() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return;
      setState(() => _wait = _wait > 0 ? _wait - 1 : 0);
      if (_wait == 0) t.cancel();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _verified() async {
    setState(() => _busy = true);
    final ok = await confirmEmailVerified(context);
    if (!mounted) return;
    setState(() => _busy = false);
    if (ok) {
      widget.onContinue();
    } else {
      showSnack(context, context.tRead('verifyEmailNotYet'), tone: SnackTone.info);
    }
  }

  Future<void> _resend() async {
    setState(() => _busy = true);
    final ok = await sendVerificationLink(context);
    if (!mounted) return;
    setState(() {
      _busy = false;
      if (ok) _wait = _cooldown;
    });
    if (ok) _tick();
    showSnack(context, context.tRead(ok ? 'verifyEmailSent' : 'verifyEmailTooSoon'), isError: !ok);
  }

  @override
  Widget build(BuildContext context) {
    final email = context.watch<AuthController>().user?.email ?? '';
    return AuthScaffold(
      aboutRole: widget.role,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Center(child: AppLogo(size: 56, borderRadius: 16)),
          const SizedBox(height: 14),
          Text(
            context.t('verifyTitle'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700, letterSpacing: -0.4, color: AppColors.neutral900),
          ),
          const SizedBox(height: 6),
          Text(
            context.t('verifySentTo', {'email': email}),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, height: 1.4, color: AppColors.neutral600),
          ),
          const SizedBox(height: 20),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(color: AppColors.amber50, borderRadius: BorderRadius.circular(8)),
            child: Text(
              context.t('verifySpam'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 14, color: AppColors.amber800),
            ),
          ),
          const SizedBox(height: 16),
          ElevatedButton(
            key: const Key('verifyDone'),
            onPressed: _busy ? null : _verified,
            child: Text(context.t('verifyEmailDone')),
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            key: const Key('verifyResend'),
            onPressed: _busy || _wait > 0 ? null : _resend,
            icon: const LucideIcon(Lucide.rotateCcw, size: 16),
            label: Text(_wait > 0 ? context.t('verifyResendIn', {'seconds': _wait}) : context.t('verifyEmailResend')),
          ),
          const SizedBox(height: 8),
          TextButton(
            key: const Key('verifyLater'),
            onPressed: _busy ? null : widget.onContinue,
            style: TextButton.styleFrom(foregroundColor: AppColors.neutral700),
            child: Text(context.t('verifyLater')),
          ),
          Text(
            context.t('verifyWhyShort'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
          ),
        ],
      ),
    );
  }
}

// ---- The green welcome screens ----

/// Emerald page with a faint pattern of the app's own icons (sow, farm shed,
/// leaf, clipboard, syringe) at 12%, content centred.
class _WelcomeBackdrop extends StatelessWidget {
  const _WelcomeBackdrop({required this.children});

  final List<Widget> children;

  // x, y (0–1 of the screen), size, tilt (degrees), which icon.
  static const _pattern = <(double, double, double, double, int)>[
    (0.05, 0.05, 40, -8, 0),
    (0.77, 0.04, 30, 20, 2),
    (0.85, 0.14, 36, 6, 1),
    (0.09, 0.18, 28, -12, 3),
    (0.64, 0.23, 24, -30, 2),
    (0.02, 0.36, 30, 14, 4),
    (0.86, 0.39, 34, 10, 0),
    (0.03, 0.52, 26, 40, 2),
    (0.87, 0.56, 30, -10, 1),
    (0.03, 0.66, 30, 8, 3),
    (0.86, 0.71, 38, -6, 0),
    (0.10, 0.82, 30, -18, 2),
    (0.51, 0.85, 26, -24, 4),
    (0.28, 0.91, 32, 4, 1),
    (0.77, 0.91, 28, 26, 2),
    (0.05, 0.94, 30, 6, 0),
  ];

  @override
  Widget build(BuildContext context) {
    final glyphs = [pigGlyph(PigIconKind.sow), farmGlyph, Lucide.leaf, Lucide.clipboardCheck, Lucide.syringe];
    return Scaffold(
      backgroundColor: AppColors.emerald700,
      body: LayoutBuilder(
        builder: (context, box) => Stack(
          children: [
            for (final p in _pattern)
              Positioned(
                left: p.$1 * box.maxWidth,
                top: p.$2 * box.maxHeight,
                child: Transform.rotate(
                  angle: p.$4 * 3.14159265 / 180,
                  child: LucideIcon(
                    glyphs[p.$5],
                    size: p.$3,
                    strokeWidth: 1.5,
                    color: AppColors.white.withValues(alpha: 0.12),
                  ),
                ),
              ),
            SafeArea(
              child: CustomScrollView(
                slivers: [
                  SliverFillRemaining(
                    hasScrollBody: false,
                    child: Center(
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 420),
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: children,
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
      ),
    );
  }
}

/// White check inside one soft green circle, title, subtitle.
class _WelcomeTitle extends StatelessWidget {
  const _WelcomeTitle({required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) => Column(
        children: [
          Container(
            width: 92,
            height: 92,
            alignment: Alignment.center,
            decoration: const BoxDecoration(color: AppColors.emerald600, shape: BoxShape.circle),
            child: Container(
              width: 60,
              height: 60,
              alignment: Alignment.center,
              decoration: const BoxDecoration(
                color: AppColors.white,
                shape: BoxShape.circle,
                boxShadow: [BoxShadow(color: Color(0x40022C22), blurRadius: 18, offset: Offset(0, 6))],
              ),
              child: const LucideIcon(Lucide.check, size: 28, color: AppColors.emerald600, strokeWidth: 3),
            ),
          ),
          const SizedBox(height: 14),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700, letterSpacing: -0.3, color: AppColors.white),
          ),
          const SizedBox(height: 6),
          Text(subtitle, textAlign: TextAlign.center, style: const TextStyle(fontSize: 14, color: AppColors.emerald100)),
        ],
      );
}

/// See-through farm card: shed, farm name, one line, role chip.
class _FarmCard extends StatelessWidget {
  const _FarmCard({required this.farm, required this.line, required this.role});

  final String farm;
  final String line;
  final String role;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: AppColors.white.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.white.withValues(alpha: 0.22)),
        ),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(11)),
              child: const LucideIcon(farmGlyph, size: 22, color: AppColors.emerald600),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(farm,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.white)),
                  Text(line, style: const TextStyle(fontSize: 12.5, color: AppColors.emerald100)),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(999)),
              child: Text(role, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.emerald700)),
            ),
          ],
        ),
      );
}

/// White card with grouped rows (a heading per group).
class _ListCard extends StatelessWidget {
  const _ListCard({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Container(
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          boxShadow: const [BoxShadow(color: Color(0x66022C22), blurRadius: 28, offset: Offset(0, 12), spreadRadius: -14)],
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
      );
}

class _ListHead extends StatelessWidget {
  const _ListHead(this.text, {this.green = false, this.first = false});

  final String text;
  final bool green;
  final bool first;

  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(
          color: AppColors.neutral50,
          border: first ? null : const Border(top: BorderSide(color: AppColors.neutral100)),
        ),
        padding: const EdgeInsets.fromLTRB(14, 9, 14, 7),
        child: Text(
          text.toUpperCase(),
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.6,
            color: green ? AppColors.emerald700 : AppColors.neutral600,
          ),
        ),
      );
}

class _ListRow extends StatelessWidget {
  const _ListRow({required this.icon, required this.title, required this.text, this.muted = false, this.trailing});

  final LucideGlyph icon;
  final String title;
  final String text;
  final bool muted;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.neutral100))),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        child: Row(
          children: [
            Container(
              width: 30,
              height: 30,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: muted ? AppColors.neutral100 : AppColors.emerald50,
                borderRadius: BorderRadius.circular(9),
              ),
              child: LucideIcon(icon, size: 16, color: muted ? AppColors.neutral600 : AppColors.emerald600),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral900)),
                  Text(text, style: const TextStyle(fontSize: 12, color: AppColors.neutral600)),
                ],
              ),
            ),
            if (trailing != null) ...[const SizedBox(width: 8), trailing!],
          ],
        ),
      );
}

class _StepNumber extends StatelessWidget {
  const _StepNumber(this.n);

  final int n;

  @override
  Widget build(BuildContext context) => Container(
        width: 22,
        height: 22,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(color: AppColors.emerald200, width: 1.5),
        ),
        child: Text('$n', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.emerald700)),
      );
}

/// White button with green text (on the green page).
class _WhiteButton extends StatelessWidget {
  const _WhiteButton({super.key, required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => ElevatedButton(
        onPressed: onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: AppColors.white,
          foregroundColor: AppColors.emerald700,
          minimumSize: const Size.fromHeight(50),
          textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(label),
            const SizedBox(width: 8),
            const LucideIcon(Lucide.arrowRight, size: 18, color: AppColors.emerald700),
          ],
        ),
      );
}

/// Owner, right after sign-up: "Your farm is ready".
class OwnerWelcomeScreen extends StatelessWidget {
  const OwnerWelcomeScreen({super.key, required this.onAddSow, required this.onLater});

  final VoidCallback onAddSow;
  final VoidCallback onLater;

  @override
  Widget build(BuildContext context) {
    final farm = context.watch<FarmController?>()?.currentFarm?.name;
    final first = welcomeFirstName(context);
    return _WelcomeBackdrop(
      children: [
        _WelcomeTitle(
          title: context.t('owTitle', {'name': first}).replaceAll(', !', '!'),
          subtitle: context.t('owSub'),
        ),
        const SizedBox(height: 18),
        _FarmCard(
          farm: (farm == null || farm.trim().isEmpty) ? 'Main Farm' : farm,
          line: context.t('owCreatedToday'),
          role: context.t('authRoleOwner'),
        ),
        const SizedBox(height: 14),
        _ListCard(
          children: [
            _ListHead(context.t('owStartHere'), green: true, first: true),
            _ListRow(
                icon: Lucide.piggyBank,
                title: context.t('owStep1'),
                text: context.t('owStep1Desc'),
                trailing: const _StepNumber(1)),
            _ListRow(
                icon: Lucide.house, title: context.t('owStep2'), text: context.t('owStep2Desc'), trailing: const _StepNumber(2)),
            _ListRow(
                icon: Lucide.syringe,
                title: context.t('owStep3'),
                text: context.t('owStep3Desc'),
                trailing: const _StepNumber(3)),
            _ListRow(
              icon: Lucide.users,
              title: context.t('owInvite'),
              text: context.t('owInviteDesc'),
              trailing: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(999)),
                child: Text(context.t('owOptional'),
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.neutral600)),
              ),
            ),
            _ListHead(context.t('owRest')),
            _ListRow(icon: Lucide.clipboardCheck, title: context.t('owAuto1'), text: context.t('owAuto1Desc'), muted: true),
            _ListRow(icon: Lucide.calendar, title: context.t('owAuto2'), text: context.t('owAuto2Desc'), muted: true),
            _ListRow(
                icon: pigGlyph(PigIconKind.sowWithPiglet),
                title: context.t('owAuto3'),
                text: context.t('owAuto3Desc'),
                muted: true),
          ],
        ),
        const SizedBox(height: 18),
        _WhiteButton(key: const Key('ownerWelcomeAddSow'), label: context.t('owAddFirstSow'), onPressed: onAddSow),
        TextButton(
          key: const Key('ownerWelcomeLater'),
          onPressed: onLater,
          style: TextButton.styleFrom(foregroundColor: AppColors.emerald100),
          child: Text(context.t('owLater')),
        ),
      ],
    );
  }
}

/// Caretaker, right after accepting an invite: "Welcome to the team".
class CaretakerJoinedScreen extends StatelessWidget {
  const CaretakerJoinedScreen({super.key, required this.farmName, required this.ownerName});

  final String farmName;
  final String ownerName;

  @override
  Widget build(BuildContext context) {
    final first = welcomeFirstName(context);
    return _WelcomeBackdrop(
      children: [
        _WelcomeTitle(
          title: context.t('joinedTitle', {'name': first}).replaceAll(', !', '!'),
          subtitle: context.t('joinedSub', {'farm': farmName}),
        ),
        const SizedBox(height: 18),
        _FarmCard(
          farm: farmName,
          line: context.t('joinedOwnerLine', {'name': ownerName}),
          role: context.t('authRoleCaretaker'),
        ),
        const SizedBox(height: 14),
        _ListCard(
          children: [
            _ListHead(context.t('joinedCanNow'), green: true, first: true),
            _ListRow(icon: Lucide.clipboardCheck, title: context.t('joinedHeat'), text: context.t('joinedAnySow')),
            _ListRow(icon: healthGlyph, title: context.t('healthPageTitle'), text: context.t('joinedAnySow')),
            _ListRow(icon: Lucide.piggyBank, title: context.t('navSowManagement'), text: context.t('navDescFarmSows')),
            _ListHead(context.t('joinedWhenGiven')),
            _ListRow(icon: Lucide.syringe, title: context.t('navCare'), text: context.t('joinedCareDesc'), muted: true),
            _ListRow(
                icon: pigGlyph(PigIconKind.sowWithPiglet),
                title: context.t('joinedFarrow'),
                text: context.t('aboutCtFarrowDo'),
                muted: true),
            _ListRow(
                icon: Lucide.squareCheckBig, title: context.t('navTasks'), text: context.t('aboutCtTaskDo'), muted: true),
          ],
        ),
        const SizedBox(height: 20),
        _WhiteButton(
          key: const Key('caretakerJoinedHome'),
          label: context.t('joinedGoHome'),
          onPressed: () => Navigator.of(context).maybePop(),
        ),
      ],
    );
  }
}
