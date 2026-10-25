import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../auth/login_help.dart';
import '../../i18n/t.dart';
import '../../state/auth_controller.dart';
import 'phone_scale.dart';

/// The brand green behind the launch and goodbye screens (same as Web's).
const launchGreen = RadialGradient(
  center: Alignment(0, -0.28),
  radius: 1.15,
  colors: [Color(0xFF12A87D), Color(0xFF047857), Color(0xFF053D2F)],
  stops: [0, 0.46, 1],
);

/// The darkest green, at the bottom of [launchGreen] (the curtain's edge).
const _deepGreen = Color(0xFF053D2F);

/// Logs out with the goodbye screen: green spreads out from the button that
/// was tapped, the logo sits in a spinning ring ("Logging out…"), the ring
/// closes into a white check ("You're logged out · See you next time,
/// Juan!"), then the green lifts away to Login. Every Log out button uses
/// this. Without the app's [SessionTransitions] (tests) it just signs out.
Future<void> logOutWithGoodbye(BuildContext context) {
  final auth = context.read<AuthController>();
  final state = _SessionTransitionsState._current;
  if (state == null || !state.mounted) return auth.signOut();
  // Where the green spreads from: the middle of what was tapped.
  Offset? from;
  final box = context.findRenderObject();
  if (box is RenderBox && box.attached && box.hasSize) {
    from = box.localToGlobal(box.size.center(Offset.zero));
  }
  return state._logout(auth, from);
}

/// Marks the logo in an app bar: when the app opens already logged in, the
/// launch logo flies up into this spot. Hidden while it lands.
class HeaderLogoAnchor extends StatefulWidget {
  const HeaderLogoAnchor({super.key, required this.child});

  final Widget child;

  @override
  State<HeaderLogoAnchor> createState() => _HeaderLogoAnchorState();
}

class _HeaderLogoAnchorState extends State<HeaderLogoAnchor> {
  static final _all = <_HeaderLogoAnchorState>[];
  static final _hidden = ValueNotifier(false);

  /// Where the newest visible anchor is on screen (null when none).
  static Rect? find() {
    for (final anchor in _all.reversed) {
      final box = anchor.context.findRenderObject();
      if (box is RenderBox && box.attached && box.hasSize) {
        return box.localToGlobal(Offset.zero) & box.size;
      }
    }
    return null;
  }

  @override
  void initState() {
    super.initState();
    _all.add(this);
  }

  @override
  void dispose() {
    _all.remove(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<bool>(
    valueListenable: _hidden,
    builder: (context, hidden, child) =>
        Opacity(opacity: hidden ? 0 : 1, child: child),
    child: widget.child,
  );
}

/// Marks Sign in's green header ([logo] false) and the logo circle in it
/// ([logo] true): when the app opens logged out, the opening green settles
/// into the header and its logo into the circle. The circle is hidden while
/// the logo lands.
class SettleAnchor extends StatefulWidget {
  const SettleAnchor({super.key, required this.logo, required this.child});

  final bool logo;
  final Widget child;

  /// Where the newest visible header (or logo circle) is on screen.
  static Rect? find({required bool logo}) {
    for (final anchor in _SettleAnchorState._all.reversed) {
      if (anchor.widget.logo != logo) continue;
      final box = anchor.context.findRenderObject();
      if (box is RenderBox && box.attached && box.hasSize) {
        return box.localToGlobal(Offset.zero) & box.size;
      }
    }
    return null;
  }

  /// False while the opening plays; the login card rises when it turns true.
  static final launchDone = ValueNotifier(true);

  @override
  State<SettleAnchor> createState() => _SettleAnchorState();
}

class _SettleAnchorState extends State<SettleAnchor> {
  static final _all = <_SettleAnchorState>[];
  static final _hidden = ValueNotifier(false);

  @override
  void initState() {
    super.initState();
    _all.add(this);
  }

  @override
  void dispose() {
    _all.remove(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => !widget.logo
      ? widget.child
      : ValueListenableBuilder<bool>(
          valueListenable: _hidden,
          builder: (context, hidden, child) =>
              Opacity(opacity: hidden ? 0 : 1, child: child),
          child: widget.child,
        );
}

/// Sits above the whole app (every MaterialApp it swaps between): the green
/// launch screen when the app opens, and the goodbye screen when someone
/// logs out.
///
/// Opening: soft light drifts across the green and faint leaves sway at the
/// edges; the pig logo pops in on a see-through circle and breathes while soft rings ripple out,
/// "Sow2Track" comes into focus, the tagline rises, a slim bar fills with a
/// shine. Then — not logged in: the green lifts away with a curved edge to
/// Login; logged in: "Welcome back, Juan!", then the green fades and the
/// logo flies up into its place in the header.
class SessionTransitions extends StatefulWidget {
  const SessionTransitions({super.key});

  @override
  State<SessionTransitions> createState() => _SessionTransitionsState();
}

enum _Phase { launch, logout, idle }

class _SessionTransitionsState extends State<SessionTransitions>
    with TickerProviderStateMixin {
  static _SessionTransitionsState? _current;

  _Phase _phase = _Phase.launch;

  /// The opening: logo, words and bar come in.
  late final _intro = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2200),
  );

  /// The slow drift of the light and leaves, and the bar's shine.
  late final _ambient = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 9),
  );
  late final _shine = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1200),
  );

  /// While loading: soft rings keep rippling out and the logo breathes.
  late final _pulse = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2000),
  );
  Timer? _pulseStart;

  /// Leaving: the green lifts ([_lift]) or fades while the logo flies.
  late final _exit = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 850),
  );
  bool _lift = true;

  /// Logged out: the green shrinks into Sign in's header (its bounds).
  Rect? _settleTo;
  Rect? _flyFrom;
  Rect? _flyTo;
  final _discKey = GlobalKey();

  /// Goodbye: the green spreads from the tap, the ring spins, then closes.
  late final _spread = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 750),
  );
  late final _spin = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1000),
  );
  late final _close = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 600),
  );
  Offset? _spreadFrom;

  bool _greeting = false;
  bool _loggedOut = false;
  String _name = '';
  bool _leaving = false;
  Timer? _giveUp;

  @override
  void initState() {
    super.initState();
    _current = this;
    SettleAnchor.launchDone.value = false;
    _ambient.repeat(reverse: true);
    _shine.repeat();
    _intro.forward().whenComplete(_maybeLeaveLaunch);
    // The rings start once the logo has popped in.
    _pulseStart = Timer(const Duration(milliseconds: 500), () {
      if (mounted && !(MediaQuery.maybeOf(context)?.disableAnimations ?? false))
        _pulse.repeat();
    });
    // The flying logo crossfades into the header's own logo at the end.
    _exit.addListener(() {
      if (_flyFrom != null && _exit.value >= 0.8)
        _HeaderLogoAnchorState._hidden.value = false;
    });
    // Never hold the app longer than this, even if loading is stuck (the
    // app's own loading screen shows underneath).
    _giveUp = Timer(const Duration(seconds: 8), () => _finish());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.maybeOf(context)?.disableAnimations ?? false) {
      _intro.duration = const Duration(milliseconds: 600);
      _exit.duration = const Duration(milliseconds: 1);
      _spread.duration = const Duration(milliseconds: 1);
      _ambient.stop();
    }
  }

  @override
  void dispose() {
    if (_current == this) _current = null;
    _HeaderLogoAnchorState._hidden.value = false;
    _SettleAnchorState._hidden.value = false;
    SettleAnchor.launchDone.value = true;
    _giveUp?.cancel();
    _pulseStart?.cancel();
    for (final c in [
      _intro,
      _ambient,
      _shine,
      _pulse,
      _exit,
      _spread,
      _spin,
      _close,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  bool _resolved(AuthController auth) =>
      auth.status != AuthStatus.unknown &&
      !(auth.status == AuthStatus.authenticated && auth.roleLoading);

  String _firstName(AuthController auth) {
    final full = (auth.profile?.displayName ?? '').trim().isNotEmpty
        ? auth.profile!.displayName
        : (auth.user?.displayName ?? '');
    return full.trim().split(RegExp(r'\s+')).first;
  }

  /// After the opening has played and we know who's here: leave the launch.
  Future<void> _maybeLeaveLaunch() async {
    if (_phase != _Phase.launch || _leaving || !_intro.isCompleted || !mounted)
      return;
    final auth = context.read<AuthController>();
    if (!_resolved(auth)) return;
    _leaving = true;
    if (auth.status == AuthStatus.authenticated) {
      _name = _firstName(auth);
      setState(() => _greeting = true);
      await Future<void>.delayed(const Duration(milliseconds: 1100));
      if (!mounted) return;
      // The logo flies to the header's logo, if Home is showing one.
      final disc = _discKey.currentContext?.findRenderObject();
      final to = _HeaderLogoAnchorState.find();
      if (disc is RenderBox && disc.hasSize && to != null) {
        _flyFrom = disc.localToGlobal(Offset.zero) & disc.size;
        // The logo is 80% of its circle: land the circle around the anchor.
        _flyTo = to.inflate(to.width * 0.125);
        _HeaderLogoAnchorState._hidden.value = true;
      }
      setState(() => _lift = false);
    } else {
      // The green settles into Sign in's header, the logo into its circle.
      final header = SettleAnchor.find(logo: false);
      final logo = SettleAnchor.find(logo: true);
      final disc = _discKey.currentContext?.findRenderObject();
      if (header != null && logo != null && disc is RenderBox && disc.hasSize) {
        _flyFrom = disc.localToGlobal(Offset.zero) & disc.size;
        _flyTo = logo;
        _settleTo = header;
        _SettleAnchorState._hidden.value = true;
      }
      setState(() => _lift = _settleTo == null);
    }
    await _exit.forward();
    _finish();
  }

  void _finish() {
    _giveUp?.cancel();
    _pulseStart?.cancel();
    _pulse.stop();
    _HeaderLogoAnchorState._hidden.value = false;
    _SettleAnchorState._hidden.value = false;
    SettleAnchor.launchDone.value = true;
    if (!mounted || _phase == _Phase.idle) return;
    setState(() => _phase = _Phase.idle);
  }

  Future<void> _logout(AuthController auth, Offset? from) async {
    if (_phase == _Phase.logout) return;
    _name = _firstName(auth);
    _exit.value = 0;
    _close.value = 0;
    _lift = true;
    _settleTo = null;
    _flyFrom = _flyTo = null;
    _spreadFrom = from;
    setState(() {
      _phase = _Phase.logout;
      _loggedOut = false;
    });
    if (!_ambient.isAnimating &&
        !(MediaQuery.maybeOf(context)?.disableAnimations ?? false)) {
      _ambient.repeat(reverse: true);
    }
    _spread.forward(from: 0);
    _spin.repeat();
    try {
      // The app swaps to Login underneath while the green covers it.
      await Future.wait([
        auth.signOut(),
        Future<void>.delayed(const Duration(milliseconds: 1500)),
      ]);
    } catch (_) {
      _spin.stop();
      _finish();
      rethrow;
    }
    if (!mounted) return;
    setState(() => _loggedOut = true);
    await _close.forward();
    _spin.stop();
    await Future<void>.delayed(const Duration(milliseconds: 1100));
    if (!mounted) return;
    await _exit.forward();
    _finish();
  }

  @override
  Widget build(BuildContext context) {
    // Opening: leave once loading is done (if the opening already played).
    if (_phase == _Phase.launch) {
      final auth = context.watch<AuthController>();
      if (_resolved(auth) && _intro.isCompleted && !_leaving) {
        WidgetsBinding.instance.addPostFrameCallback(
          (_) => _maybeLeaveLaunch(),
        );
      }
    }
    if (_phase == _Phase.idle) return const SizedBox.shrink();

    final size = MediaQuery.sizeOf(context);
    final lip = size.height * 0.12;
    final green = Stack(
      clipBehavior: Clip.none,
      children: [
        const Positioned.fill(
          child: DecoratedBox(decoration: BoxDecoration(gradient: launchGreen)),
        ),
        Positioned.fill(child: _Ambient(animation: _ambient)),
        // The curtain's curved bottom edge, just below the screen (seen only as it lifts).
        Positioned(
          left: -size.width * 0.1,
          right: -size.width * 0.1,
          top: size.height,
          height: lip,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: _deepGreen,
              borderRadius: BorderRadius.vertical(
                bottom: Radius.elliptical(size.width * 0.6, lip),
              ),
            ),
          ),
        ),
        Positioned.fill(
          child: DefaultTextStyle(
            style: const TextStyle(
              color: Colors.white,
              decoration: TextDecoration.none,
            ),
            child: _phase == _Phase.launch
                ? AnimatedBuilder(
                    animation: _exit,
                    // Settling: the name, tagline and bar fade as the green shrinks.
                    builder: (context, child) => Opacity(
                      opacity: _settleTo == null
                          ? 1
                          : (1 - _exit.value * 2.5).clamp(0.0, 1.0),
                      child: child,
                    ),
                    child: _launch(context),
                  )
                : _goodbye(context),
          ),
        ),
      ],
    );

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Stack(
        children: [
          AnimatedBuilder(
            animation: Listenable.merge([_exit, _spread]),
            builder: (context, child) {
              final t = _exit.value;
              Widget out = child!;
              if (_phase == _Phase.logout && _spread.value < 1) {
                out = ClipPath(
                  clipper: _SpreadClipper(
                    _spreadFrom ?? size.center(Offset.zero),
                    Curves.easeInOutCubic.transform(_spread.value),
                  ),
                  child: out,
                );
              }
              if (_settleTo != null) {
                final e = Curves.easeInOutCubic.transform(t);
                return ClipPath(
                  clipper: _SettleClipper(
                    ui.lerpDouble(size.height + lip, _settleTo!.bottom, e)!,
                    26 * e,
                  ),
                  child: out,
                );
              }
              if (_lift) {
                return Transform.translate(
                  offset: Offset(
                    0,
                    -(size.height + lip) * Curves.easeInOutCubic.transform(t),
                  ),
                  child: out,
                );
              }
              return Opacity(
                opacity:
                    1 - Curves.easeOut.transform((t / 0.6).clamp(0.0, 1.0)),
                child: out,
              );
            },
            child: green,
          ),
          if (_flyFrom != null && _flyTo != null) _flyer(),
        ],
      ),
    );
  }

  /// The logo on its way to the header: the circle melts away as it lands.
  Widget _flyer() => AnimatedBuilder(
    animation: _exit,
    builder: (context, _) {
      final t = Curves.easeInOutCubic.transform(_exit.value);
      final rect = Rect.lerp(_flyFrom, _flyTo, t)!;
      final fade = _exit.value < 0.8 ? 1.0 : 1 - (_exit.value - 0.8) / 0.2;
      return Positioned.fromRect(
        rect: rect,
        child: IgnorePointer(
          child: Opacity(
            opacity: fade.clamp(0.0, 1.0),
            child: LogoDisc(
              size: rect.width,
              frosted: _settleTo != null ? 1 : 1 - t,
            ),
          ),
        ),
      );
    },
  );

  /// 0 → 1 over [from]–[to] of the opening, with [curve].
  Animation<double> _part(
    double from,
    double to, [
    Curve curve = Curves.easeOut,
  ]) => CurvedAnimation(
    parent: _intro,
    curve: Interval(from, to, curve: curve),
  );

  Widget _rise(Animation<double> a, Widget child, {bool focus = false}) =>
      AnimatedBuilder(
        animation: a,
        builder: (context, child) {
          Widget out = Transform.translate(
            offset: Offset(0, 8 * (1 - a.value)),
            child: child,
          );
          final blur = 7 * (1 - a.value);
          if (focus && blur > 0.05) {
            out = ImageFiltered(
              imageFilter: ui.ImageFilter.blur(sigmaX: blur, sigmaY: blur),
              child: out,
            );
          }
          return Opacity(opacity: a.value.clamp(0.0, 1.0), child: out);
        },
        child: child,
      );

  /// A soft ring rippling out from the logo; [offset] starts it half a beat later.
  Widget _halo(double offset) => AnimatedBuilder(
    animation: _pulse,
    builder: (context, _) {
      final v = (_pulse.value + offset) % 1;
      return Transform.scale(
        scale: 1 + 0.75 * v,
        child: Opacity(
          opacity: _pulse.isAnimating ? (0.55 * (1 - v)).clamp(0.0, 1.0) : 0,
          child: Container(
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(
                color: Colors.white.withValues(alpha: 0.55),
                width: 1.5,
              ),
            ),
          ),
        ),
      );
    },
  );

  Widget _launch(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final disc = width * 0.36;
    final k = PhoneScale.factorOf(context);
    final pop = _part(0, 0.36, Curves.easeOutBack);
    final show = _part(0, 0.25);
    final bar = _part(0.27, 0.95, Curves.easeInOut);
    return Stack(
      children: [
        Align(
          alignment: const Alignment(0, -0.12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox.square(
                dimension: disc,
                child: Stack(
                  clipBehavior: Clip.none,
                  alignment: Alignment.center,
                  children: [
                    // Two soft rings keep rippling out, half a beat apart.
                    Positioned.fill(child: _halo(0)),
                    Positioned.fill(child: _halo(0.5)),
                    AnimatedBuilder(
                      animation: Listenable.merge([_intro, _pulse]),
                      builder: (context, child) {
                        // Pops in, then breathes gently with the rings.
                        final breathe =
                            1 +
                            0.0225 * (1 - math.cos(2 * math.pi * _pulse.value));
                        return Opacity(
                          // Hidden while it flies (the flyer is drawn instead).
                          opacity: _flyFrom != null ? 0 : show.value,
                          child: Transform.scale(
                            scale: (0.7 + 0.3 * pop.value) * breathe,
                            child: child,
                          ),
                        );
                      },
                      child: LogoDisc(key: _discKey, size: disc),
                    ),
                  ],
                ),
              ),
              SizedBox(height: 20 * k),
              _rise(
                _part(0.12, 0.45),
                focus: true,
                Text(
                  'Sow2Track',
                  style: TextStyle(
                    fontSize: 24 * k,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.5,
                  ),
                ),
              ),
              const SizedBox(height: 4),
              _rise(
                _part(0.22, 0.5),
                AnimatedSwitcher(
                  duration: const Duration(milliseconds: 400),
                  transitionBuilder: (child, a) => FadeTransition(
                    opacity: a,
                    child: SlideTransition(
                      position: Tween(
                        begin: const Offset(0, 0.45),
                        end: Offset.zero,
                      ).animate(a),
                      child: child,
                    ),
                  ),
                  child: _greeting
                      ? Text(
                          _name.isEmpty
                              ? context.t('welcomeBack')
                              : context.t('welcomeBackName', {'name': _name}),
                          key: const ValueKey('greet'),
                          style: TextStyle(
                            fontSize: 14 * k,
                            fontWeight: FontWeight.w600,
                          ),
                        )
                      : Text(
                          context.t('aboutSubtitle'),
                          key: const ValueKey('tag'),
                          style: TextStyle(
                            fontSize: 12 * k,
                            color: Colors.white.withValues(alpha: 0.82),
                          ),
                        ),
                ),
              ),
            ],
          ),
        ),
        // The slim bar (with a shine) and who made it.
        Positioned(
          left: 0,
          right: 0,
          bottom: MediaQuery.paddingOf(context).bottom + 40,
          child: AnimatedOpacity(
            opacity: _greeting ? 0 : 1,
            duration: const Duration(milliseconds: 300),
            child: FadeTransition(
              opacity: _part(0.28, 0.55),
              child: Column(
                children: [
                  SizedBox(
                    width: width * 0.34,
                    height: 3,
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(3),
                      child: AnimatedBuilder(
                        animation: Listenable.merge([bar, _shine]),
                        builder: (context, _) => CustomPaint(
                          painter: _BarPainter(bar.value, _shine.value),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text.rich(
                    TextSpan(
                      text: '${context.t('launchBy')} ',
                      children: const [
                        TextSpan(
                          text: madeBy,
                          style: TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ],
                    ),
                    style: TextStyle(
                      fontSize: 11,
                      letterSpacing: 0.4,
                      color: Colors.white.withValues(alpha: 0.7),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _goodbye(BuildContext context) {
    final words = _loggedOut
        ? (
            context.t('loggedOutTitle'),
            _name.isEmpty
                ? context.t('seeYouNextTime')
                : context.t('seeYouNextTimeName', {'name': _name}),
          )
        : (context.t('loggingOut'), context.t('loggingOutSub'));
    // The ring and words come in once the green has spread.
    final shown = CurvedAnimation(
      parent: _spread,
      curve: const Interval(0.45, 1, curve: Curves.easeOut),
    );
    return FadeTransition(
      opacity: shown,
      child: Center(
        // The mockup's numbers, scaled to this phone like the login screens.
        child: PhoneScale(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox.square(
                dimension: 100,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    AnimatedBuilder(
                      animation: Listenable.merge([_spin, _close]),
                      builder: (context, _) => CustomPaint(
                        size: const Size.square(100),
                        painter: _RingPainter(
                          turn: _spin.value,
                          closed: Curves.easeOut.transform(_close.value),
                        ),
                      ),
                    ),
                    AnimatedSwitcher(
                      duration: const Duration(milliseconds: 420),
                      switchInCurve: Curves.easeOutBack,
                      transitionBuilder: (child, a) => ScaleTransition(
                        scale: Tween(begin: 0.55, end: 1.0).animate(a),
                        child: FadeTransition(opacity: a, child: child),
                      ),
                      child: _loggedOut
                          ? Container(
                              key: const ValueKey('check'),
                              width: 60,
                              height: 60,
                              decoration: const BoxDecoration(
                                color: Colors.white,
                                shape: BoxShape.circle,
                                boxShadow: [
                                  BoxShadow(
                                    color: Color(0x40000000),
                                    blurRadius: 24,
                                    offset: Offset(0, 10),
                                    spreadRadius: -10,
                                  ),
                                ],
                              ),
                              child: AnimatedBuilder(
                                animation: _close,
                                builder: (context, _) => CustomPaint(
                                  painter: _CheckPainter(
                                    Curves.easeOut.transform(_close.value),
                                  ),
                                ),
                              ),
                            )
                          : const LogoDisc(key: ValueKey('logo'), size: 74),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              AnimatedSwitcher(
                duration: const Duration(milliseconds: 400),
                transitionBuilder: (child, a) => FadeTransition(
                  opacity: a,
                  child: SlideTransition(
                    position: Tween(
                      begin: const Offset(0, 0.25),
                      end: Offset.zero,
                    ).animate(a),
                    child: child,
                  ),
                ),
                child: Column(
                  key: ValueKey(_loggedOut),
                  children: [
                    Text(
                      words.$1,
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w700,
                        letterSpacing: -0.2,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      words.$2,
                      style: TextStyle(
                        fontSize: 12.5,
                        color: Colors.white.withValues(alpha: 0.85),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The pig logo on a soft see-through circle with a thin white edge.
/// [frosted] 1 → 0 melts the circle away (the flight into the header).
class LogoDisc extends StatelessWidget {
  const LogoDisc({super.key, required this.size, this.frosted = 1});

  final double size;
  final double frosted;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: 0.15 * frosted),
      shape: BoxShape.circle,
      border: Border.all(
        color: Colors.white.withValues(alpha: 0.35 * frosted),
        width: 1.5,
      ),
      boxShadow: [
        BoxShadow(
          color: Colors.black.withValues(alpha: 0.25 * frosted),
          blurRadius: 36,
          offset: const Offset(0, 16),
          spreadRadius: -16,
        ),
      ],
    ),
    child: Image.asset(
      'assets/pig_nobg.png',
      width: size * 0.8,
      height: size * 0.8,
    ),
  );
}

/// Soft light drifting across the green and faint leaves swaying at the
/// edges, so the screen isn't flat.
class _Ambient extends StatelessWidget {
  const _Ambient({required this.animation});

  final Animation<double> animation;

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: RepaintBoundary(
      child: AnimatedBuilder(
        animation: animation,
        builder: (context, _) => CustomPaint(
          painter: _AmbientPainter(Curves.easeInOut.transform(animation.value)),
        ),
      ),
    ),
  );
}

class _AmbientPainter extends CustomPainter {
  _AmbientPainter(this.t);

  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    void glow(Offset c, double r, Color color) {
      canvas.drawCircle(
        c,
        r,
        Paint()
          ..shader = RadialGradient(colors: [color, color.withValues(alpha: 0)])
              .createShader(Rect.fromCircle(center: c, radius: r)),
      );
    }

    glow(
      Offset(w * (0.1 + 0.18 * t), h * (0.12 + 0.08 * t)),
      w * 0.55,
      const Color(0x3D6EE7B7),
    );
    glow(
      Offset(w * (0.95 - 0.16 * t), h * (0.88 - 0.07 * t)),
      w * 0.5,
      const Color(0x3310B981),
    );

    final leaf = Paint()..color = Colors.white.withValues(alpha: 0.07);
    void drawLeaf(Offset at, double scale, double angle) {
      canvas.save();
      canvas.translate(at.dx, at.dy);
      canvas.rotate(angle + 0.1 * (t - 0.5));
      canvas.scale(scale / 100);
      canvas.drawPath(_leafPath, leaf);
      canvas.restore();
    }

    drawLeaf(Offset(-w * 0.06, h * 0.86), w * 0.36, -0.32);
    drawLeaf(Offset(w * 1.05, h * 0.16), w * 0.36, 2.8);
    drawLeaf(Offset(w * 0.86, h * 1.02), w * 0.24, -1.05);
  }

  static final _leafPath = Path()
    ..moveTo(10, 90)
    ..cubicTo(10, 40, 45, 8, 92, 8)
    ..cubicTo(92, 55, 60, 92, 10, 90)
    ..close();

  @override
  bool shouldRepaint(_AmbientPainter old) => old.t != t;
}

/// The slim loading bar: white fill up to [value], with a light shine
/// running along it ([shine] 0 → 1 repeating).
class _BarPainter extends CustomPainter {
  _BarPainter(this.value, this.shine);

  final double value;
  final double shine;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(
      Offset.zero & size,
      Paint()..color = Colors.white.withValues(alpha: 0.2),
    );
    final fill = Rect.fromLTWH(0, 0, size.width * value, size.height);
    canvas.drawRect(fill, Paint()..color = Colors.white);
    final sw = size.width * 0.4;
    final x = -sw + (size.width + sw) * shine;
    canvas.save();
    canvas.clipRect(fill);
    canvas.drawRect(
      Rect.fromLTWH(x, 0, sw, size.height),
      Paint()
        ..shader = const LinearGradient(
          colors: [Color(0x0010A37A), Color(0x8C10A37A), Color(0x0010A37A)],
        ).createShader(Rect.fromLTWH(x, 0, sw, size.height)),
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(_BarPainter old) =>
      old.value != value || old.shine != shine;
}

/// The green spreading out from the tap ([t] 0 → 1 covers the screen).
class _SpreadClipper extends CustomClipper<Path> {
  _SpreadClipper(this.center, this.t);

  final Offset center;
  final double t;

  @override
  Path getClip(Size size) {
    final far = [
      Offset.zero,
      Offset(size.width, 0),
      Offset(0, size.height),
      Offset(size.width, size.height),
    ].map((c) => (c - center).distance).reduce(math.max);
    return Path()..addOval(Rect.fromCircle(center: center, radius: far * t));
  }

  @override
  bool shouldReclip(_SpreadClipper old) => old.t != t || old.center != center;
}

/// The goodbye ring: a short white arc spinning on a faint track, then
/// growing into a full circle as it closes ([closed] 0 → 1).
class _RingPainter extends CustomPainter {
  _RingPainter({required this.turn, required this.closed});

  final double turn;
  final double closed;

  @override
  void paint(Canvas canvas, Size size) {
    final r = (Offset.zero & size).deflate(3);
    canvas.drawArc(
      r,
      0,
      math.pi * 2,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3
        ..color = Colors.white.withValues(alpha: 0.2),
    );
    final sweep = (math.pi * 0.6) + (math.pi * 1.4) * closed;
    final start = -math.pi / 2 + (1 - closed) * turn * math.pi * 2;
    canvas.drawArc(
      r,
      start,
      sweep,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3
        ..strokeCap = StrokeCap.round
        ..color = Colors.white,
    );
  }

  @override
  bool shouldRepaint(_RingPainter old) =>
      old.turn != turn || old.closed != closed;
}

/// A green check drawn in as [progress] goes 0 → 1.
class _CheckPainter extends CustomPainter {
  _CheckPainter(this.progress);

  final double progress;

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width;
    final path = Path()
      ..moveTo(s * 0.30, s * 0.52)
      ..lineTo(s * 0.44, s * 0.66)
      ..lineTo(s * 0.71, s * 0.38);
    final metric = path.computeMetrics().first;
    canvas.drawPath(
      metric.extractPath(0, metric.length * progress),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..color = const Color(0xFF047857),
    );
  }

  @override
  bool shouldRepaint(_CheckPainter old) => old.progress != progress;
}

/// The opening green while it settles into Sign in's header: everything
/// above [bottom], with the header's curved edge (depth [curve]).
class _SettleClipper extends CustomClipper<Path> {
  _SettleClipper(this.bottom, this.curve);

  final double bottom;
  final double curve;

  @override
  Path getClip(Size size) => Path()
    ..addRRect(
      RRect.fromLTRBAndCorners(
        0,
        -size.height,
        size.width,
        bottom,
        bottomLeft: Radius.elliptical(size.width / 2, curve),
        bottomRight: Radius.elliptical(size.width / 2, curve),
      ),
    );

  @override
  bool shouldReclip(_SettleClipper old) =>
      old.bottom != bottom || old.curve != curve;
}
