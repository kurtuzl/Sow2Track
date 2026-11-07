import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../shared/widgets/phone_scale.dart';
import '../i18n/t.dart';
import '../shared/widgets/auth_scaffold.dart';
import '../shared/widgets/farm_icon.dart';
import '../shared/widgets/green_header.dart';
import '../shared/widgets/health_icon.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/role_selector.dart';
import '../shared/widgets/snack.dart';
import '../shared/widgets/verify_email_banner.dart';
import '../state/auth_controller.dart';
import '../state/farm_controller.dart';
import '../tour/guided_tour.dart';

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
  const FirstRunScreen({
    super.key,
    required this.isOwner,
    required this.onDone,
  });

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
    // Continue goes Home, where the tour starts by itself (once);
    // Skip the tour remembers it first, so Home opens without it.
    return OwnerWelcomeScreen(
      onContinue: () => widget.onDone(null),
      onSkip: () async {
        await markPhoneTourSeen(context);
        widget.onDone(null);
      },
    );
  }
}

/// "Check your inbox" — the link was sent at sign-up. Same card as Web's
/// "Check your email".
class VerifyEmailScreen extends StatefulWidget {
  const VerifyEmailScreen({
    super.key,
    required this.role,
    required this.onContinue,
  });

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
      showSnack(
        context,
        context.tRead('verifyEmailNotYet'),
        tone: SnackTone.info,
      );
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
    showSnack(
      context,
      context.tRead(ok ? 'verifyEmailSent' : 'verifyEmailTooSoon'),
      isError: !ok,
    );
  }

  @override
  Widget build(BuildContext context) {
    final email = context.watch<AuthController>().user?.email ?? '';
    return AuthScaffold(
      title: context.t('verifyTitle'),
      subtitle: context.t('verifySentTo', {'email': email}),
      icon: Lucide.mail,
      aboutRole: widget.role,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.amber50,
              borderRadius: BorderRadius.circular(8),
            ),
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
            label: Text(
              _wait > 0
                  ? context.t('verifyResendIn', {'seconds': _wait})
                  : context.t('verifyEmailResend'),
            ),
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

// ---- The green welcome screens (same as the mockup) ----

/// The brand green with soft light and swaying leaves; the content rises in,
/// one part after another, centred and fitting one screen.
class _WelcomePage extends StatefulWidget {
  const _WelcomePage({required this.children});

  final List<Widget> children;

  @override
  State<_WelcomePage> createState() => _WelcomePageState();
}

class _WelcomePageState extends State<_WelcomePage>
    with SingleTickerProviderStateMixin {
  late final _in = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1400),
  )..forward();

  @override
  void dispose() {
    _in.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final count = widget.children.length;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      // The mockup's size on this phone (see PhoneScale.drawnFor).
      child: PhoneScale(
        drawnFor: 360,
        child: Scaffold(
          backgroundColor: AppColors.emerald700,
          body: DecoratedBox(
            decoration: const BoxDecoration(gradient: authHeaderGreen),
            child: Stack(
              children: [
                const Positioned.fill(child: GreenHeaderLeaves()),
                SafeArea(
                  child: CustomScrollView(
                    slivers: [
                      SliverFillRemaining(
                        hasScrollBody: false,
                        child: Center(
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 420),
                            child: Padding(
                              padding: const EdgeInsets.fromLTRB(
                                16,
                                18,
                                16,
                                16,
                              ),
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  for (var i = 0; i < count; i++)
                                    _RiseFrom(
                                      animation: CurvedAnimation(
                                        parent: _in,
                                        curve: Interval(
                                          0.25 + 0.5 * i / count,
                                          (0.65 + 0.5 * i / count).clamp(0, 1),
                                          curve: const Cubic(0.2, 0.8, 0.2, 1),
                                        ),
                                      ),
                                      // The check ring plays its own entrance.
                                      still: i == 0,
                                      child: widget.children[i],
                                    ),
                                ],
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
        ),
      ),
    );
  }
}

class _RiseFrom extends StatelessWidget {
  const _RiseFrom({
    required this.animation,
    required this.child,
    this.still = false,
  });

  final Animation<double> animation;
  final Widget child;
  final bool still;

  @override
  Widget build(BuildContext context) => still
      ? child
      : AnimatedBuilder(
          animation: animation,
          builder: (context, child) => Opacity(
            opacity: animation.value,
            child: Transform.translate(
              offset: Offset(0, 14 * (1 - animation.value)),
              child: child,
            ),
          ),
          child: child,
        );
}

/// The ring draws itself, a white dot pops in with a check, then two soft
/// rings ripple out; title and the line under it.
class _WelcomeTitle extends StatefulWidget {
  const _WelcomeTitle({required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  State<_WelcomeTitle> createState() => _WelcomeTitleState();
}

class _WelcomeTitleState extends State<_WelcomeTitle>
    with SingleTickerProviderStateMixin {
  late final _play = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2200),
  )..forward();

  @override
  void dispose() {
    _play.dispose();
    super.dispose();
  }

  Animation<double> _part(
    double from,
    double to, [
    Curve curve = Curves.easeOut,
  ]) => CurvedAnimation(
    parent: _play,
    curve: Interval(from, to, curve: curve),
  );

  @override
  Widget build(BuildContext context) {
    final arc = _part(0.05, 0.4, const Cubic(0.2, 0.8, 0.2, 1));
    final dot = _part(0.25, 0.45, Curves.easeOutBack);
    final halo1 = _part(0.45, 1);
    final halo2 = _part(0.6, 1);
    final words = _part(0.15, 0.45);
    Widget halo(Animation<double> a) => AnimatedBuilder(
      animation: a,
      builder: (context, _) => Transform.scale(
        scale: 1 + 0.8 * a.value,
        child: Container(
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(
              color: AppColors.white.withValues(
                alpha: a.value == 0 ? 0 : 0.8 * (1 - a.value),
              ),
              width: 1.5,
            ),
          ),
        ),
      ),
    );
    return Column(
      children: [
        SizedBox.square(
          dimension: 72,
          child: Stack(
            clipBehavior: Clip.none,
            alignment: Alignment.center,
            children: [
              Positioned.fill(child: halo(halo1)),
              Positioned.fill(child: halo(halo2)),
              Positioned.fill(
                child: AnimatedBuilder(
                  animation: arc,
                  builder: (context, _) =>
                      CustomPaint(painter: _RingArcPainter(arc.value)),
                ),
              ),
              AnimatedBuilder(
                animation: dot,
                builder: (context, child) => Opacity(
                  opacity: dot.value.clamp(0.0, 1.0),
                  child: Transform.scale(
                    scale: 0.4 + 0.6 * dot.value,
                    child: child,
                  ),
                ),
                child: Container(
                  width: 52,
                  height: 52,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: AppColors.white,
                    shape: BoxShape.circle,
                    boxShadow: [
                      BoxShadow(
                        color: Color(0x40022C22),
                        blurRadius: 18,
                        offset: Offset(0, 6),
                      ),
                    ],
                  ),
                  child: const LucideIcon(
                    Lucide.check,
                    size: 26,
                    color: AppColors.emerald700,
                    strokeWidth: 3,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        FadeTransition(
          opacity: words,
          child: Column(
            children: [
              Text(
                widget.title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 21,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.3,
                  color: AppColors.white,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                widget.subtitle,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 13.5,
                  height: 1.35,
                  color: AppColors.white.withValues(alpha: 0.85),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _RingArcPainter extends CustomPainter {
  _RingArcPainter(this.t);

  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final track = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3
      ..color = AppColors.white.withValues(alpha: 0.2);
    canvas.drawArc(rect.deflate(1.5), 0, 6.2832, false, track);
    if (t <= 0) return;
    final arc = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round
      ..color = AppColors.white;
    canvas.drawArc(rect.deflate(1.5), -1.5708, 6.2832 * t, false, arc);
  }

  @override
  bool shouldRepaint(_RingArcPainter old) => old.t != t;
}

/// See-through farm card: shed, farm name, one line, role chip.
class _FarmCard extends StatelessWidget {
  const _FarmCard({required this.farm, required this.line, required this.role});

  final String farm;
  final String line;
  final String role;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
    decoration: BoxDecoration(
      color: AppColors.white.withValues(alpha: 0.12),
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: AppColors.white.withValues(alpha: 0.22)),
    ),
    child: Row(
      children: [
        Container(
          width: 36,
          height: 36,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: AppColors.white,
            borderRadius: BorderRadius.circular(10),
          ),
          child: const LucideIcon(
            farmGlyph,
            size: 20,
            color: AppColors.emerald600,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                farm,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  color: AppColors.white,
                ),
              ),
              Text(
                line,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.emerald100,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
          decoration: BoxDecoration(
            color: AppColors.white,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            role,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.emerald700,
            ),
          ),
        ),
      ],
    ),
  );
}

/// One welcome tile: icon, name (always two lines' room, so a row lines up), one short line.
class WelcomeTile {
  const WelcomeTile(this.icon, this.name, this.line);

  final LucideGlyph icon;
  final String name;
  final String line;
}

/// The light mint card: two groups of three white tiles (green, then blue),
/// and a green bell strip at the bottom.
class WelcomeTileCard extends StatelessWidget {
  const WelcomeTileCard({
    super.key,
    required this.green,
    required this.greenTiles,
    required this.blue,
    required this.blueTiles,
    this.bell,
    this.flat = false,
  });

  final String green;
  final List<WelcomeTile> greenTiles;
  final String blue;
  final List<WelcomeTile> blueTiles;

  /// The green bell strip at the bottom (none when null).
  final String? bell;

  /// Inside a sheet: no card edge or shadow, just the mint area.
  final bool flat;

  Widget _group(String title, List<WelcomeTile> tiles, bool isBlue) {
    final ink = isBlue ? AppColors.blue700 : AppColors.emerald700;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 2, bottom: 7),
          child: Row(
            children: [
              Container(
                width: 13,
                height: 13,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: isBlue ? AppColors.blue100 : AppColors.emerald100,
                  shape: BoxShape.circle,
                ),
                child: Container(
                  width: 7,
                  height: 7,
                  decoration: BoxDecoration(
                    color: isBlue ? AppColors.blue500 : AppColors.emerald500,
                    shape: BoxShape.circle,
                  ),
                ),
              ),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  title.toUpperCase(),
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.5,
                    color: ink,
                  ),
                ),
              ),
            ],
          ),
        ),
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (var i = 0; i < tiles.length; i++) ...[
                if (i > 0) const SizedBox(width: 7),
                Expanded(child: _tile(tiles[i], isBlue)),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _tile(WelcomeTile tile, bool isBlue) => Container(
    padding: const EdgeInsets.fromLTRB(5, 10, 5, 9),
    decoration: BoxDecoration(
      color: AppColors.white,
      borderRadius: BorderRadius.circular(12),
      border: Border.all(
        color: isBlue ? AppColors.blue200 : AppColors.emerald200,
      ),
      boxShadow: [
        BoxShadow(
          color: (isBlue ? AppColors.blue600 : AppColors.emerald700).withValues(
            alpha: 0.12,
          ),
          blurRadius: 6,
          offset: const Offset(0, 2),
          spreadRadius: -3,
        ),
      ],
    ),
    child: Column(
      children: [
        Container(
          width: 30,
          height: 30,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: isBlue ? AppColors.blue50 : AppColors.emerald50,
            borderRadius: BorderRadius.circular(9),
          ),
          child: LucideIcon(
            tile.icon,
            size: 16,
            color: isBlue ? AppColors.blue600 : AppColors.emerald600,
          ),
        ),
        const SizedBox(height: 5),
        SizedBox(
          height: 30,
          child: Center(
            child: Text(
              tile.name,
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 11.5,
                height: 1.2,
                fontWeight: FontWeight.w700,
                color: AppColors.neutral900,
              ),
            ),
          ),
        ),
        const SizedBox(height: 2),
        Text(
          tile.line,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 10,
            height: 1.3,
            color: AppColors.neutral600,
          ),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) => Container(
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: const Color(0xFFF1FAF5),
      borderRadius: flat ? null : BorderRadius.circular(18),
      boxShadow: flat
          ? null
          : const [
              BoxShadow(
                color: Color(0x66022C22),
                blurRadius: 28,
                offset: Offset(0, 12),
                spreadRadius: -14,
              ),
            ],
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _group(green, greenTiles, false),
              const SizedBox(height: 12),
              _group(blue, blueTiles, true),
            ],
          ),
        ),
        if (bell != null)
          Container(
            padding: const EdgeInsets.fromLTRB(12, 9, 12, 9),
            decoration: const BoxDecoration(
              color: AppColors.emerald50,
              border: Border(top: BorderSide(color: AppColors.emerald100)),
            ),
            child: Row(
              children: [
                Container(
                  width: 22,
                  height: 22,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: AppColors.emerald600,
                    shape: BoxShape.circle,
                  ),
                  child: const LucideIcon(
                    Lucide.bell,
                    size: 12,
                    color: AppColors.white,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    bell!,
                    style: const TextStyle(
                      fontSize: 11.5,
                      height: 1.35,
                      fontWeight: FontWeight.w500,
                      color: AppColors.emerald800,
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    ),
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
      // The mockup's white button: 46 high, 14 semibold, "Continue →".
      minimumSize: const Size.fromHeight(46),
      fixedSize: const Size.fromHeight(46),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
    ),
    child: Text('$label →'),
  );
}

/// "Skip the tour" and "You can find it later in Settings", under Continue.
class _SkipTour extends StatefulWidget {
  const _SkipTour({super.key, required this.onSkip});

  final Future<void> Function() onSkip;

  @override
  State<_SkipTour> createState() => _SkipTourState();
}

class _SkipTourState extends State<_SkipTour> {
  bool _busy = false;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      TextButton(
        onPressed: _busy
            ? null
            : () async {
                setState(() => _busy = true);
                await widget.onSkip();
                if (mounted) setState(() => _busy = false);
              },
        style: TextButton.styleFrom(
          foregroundColor: AppColors.white,
          disabledForegroundColor: AppColors.white.withValues(alpha: 0.7),
          minimumSize: const Size(0, 36),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
        ),
        child: Text(context.t('wcSkipTour')),
      ),
      Text(
        context.t('wcFindLater'),
        textAlign: TextAlign.center,
        style: const TextStyle(fontSize: 12, color: AppColors.emerald200),
      ),
    ],
  );
}

/// Owner, right after sign-up: "Your farm is ready" — what an owner can do
/// in the app. Continue opens Home with the guided tour; Skip the tour opens
/// it without.
class OwnerWelcomeScreen extends StatelessWidget {
  const OwnerWelcomeScreen({
    super.key,
    required this.onContinue,
    required this.onSkip,
  });

  final VoidCallback onContinue;
  final Future<void> Function() onSkip;

  @override
  Widget build(BuildContext context) {
    final farm = context.watch<FarmController?>()?.currentFarm?.name;
    final first = welcomeFirstName(context);
    return _WelcomePage(
      children: [
        _WelcomeTitle(
          title: context.t('owTitle', {'name': first}).replaceAll(', !', '!'),
          subtitle: context.t('wcNextTour'),
        ),
        const SizedBox(height: 14),
        _FarmCard(
          farm: (farm == null || farm.trim().isEmpty) ? 'Main Farm' : farm,
          line: context.t('owCreatedToday'),
          role: context.t('authRoleOwner'),
        ),
        const SizedBox(height: 10),
        WelcomeTileCard(
          green: context.t('wcOwnerGroupSows'),
          greenTiles: [
            WelcomeTile(
              Lucide.piggyBank,
              context.t('navSowBoarManagement'),
              context.t('navDescSowsBoars'),
            ),
            WelcomeTile(
              farmGlyph,
              context.t('navHome'),
              context.t('wcPhoneBreeding'),
            ),
            WelcomeTile(
              healthGlyph,
              context.t('healthPageTitle'),
              context.t('navDescHealth'),
            ),
          ],
          blue: context.t('wcOwnerGroupWork'),
          blueTiles: [
            WelcomeTile(
              Lucide.syringe,
              context.t('navCare'),
              context.t('navDescCare'),
            ),
            WelcomeTile(
              Lucide.squareCheckBig,
              context.t('navTasks'),
              context.t('navDescTasks'),
            ),
            WelcomeTile(
              Lucide.users,
              context.t('ctStatCaretakers'),
              context.t('navDescCaretaker'),
            ),
          ],
          bell: context.t('wcOwnerBell'),
        ),
        const SizedBox(height: 14),
        _WhiteButton(
          key: const Key('ownerWelcomeContinue'),
          label: context.t('wcContinue'),
          onPressed: onContinue,
        ),
        const SizedBox(height: 6),
        _SkipTour(key: const Key('ownerWelcomeSkipTour'), onSkip: onSkip),
      ],
    );
  }
}

/// Caretaker, right after accepting an invite: "Welcome to the team".
class CaretakerJoinedScreen extends StatelessWidget {
  const CaretakerJoinedScreen({
    super.key,
    required this.farmName,
    required this.ownerName,
  });

  final String farmName;
  final String ownerName;

  @override
  Widget build(BuildContext context) {
    final first = welcomeFirstName(context);
    final owner = ownerName.trim().split(RegExp(r'\s+')).first;
    return _WelcomePage(
      children: [
        _WelcomeTitle(
          title: context
              .t('joinedTitle', {'name': first})
              .replaceAll(', !', '!'),
          subtitle:
              '${context.t('joinedSub', {'farm': farmName})} ${context.t('wcNextTour')}',
        ),
        const SizedBox(height: 14),
        _FarmCard(
          farm: farmName,
          line: context.t('joinedOwnerLine', {'name': ownerName}),
          role: context.t('authRoleCaretaker'),
        ),
        const SizedBox(height: 10),
        WelcomeTileCard(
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
          blue: context.t('wcCtGiven', {'name': owner}),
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
          bell: context.t('wcCtBell', {'name': owner}),
        ),
        const SizedBox(height: 14),
        // Continue: the guided tour (in place of this screen), then Home.
        _WhiteButton(
          key: const Key('caretakerJoinedHome'),
          label: context.t('wcContinue'),
          onPressed: () {
            phoneTourAsked(context);
            Navigator.of(context)
                .pushReplacement(guidedTourRoute(caretaker: true));
          },
        ),
        const SizedBox(height: 6),
        _SkipTour(
          key: const Key('caretakerJoinedSkipTour'),
          onSkip: () async {
            phoneTourAsked(context);
            final nav = Navigator.of(context);
            await markPhoneTourSeen(context);
            nav.maybePop();
          },
        ),
      ],
    );
  }
}
