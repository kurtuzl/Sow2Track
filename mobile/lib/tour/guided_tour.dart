import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../services/user_api.dart';
import '../shared/widgets/lucide_icons.dart';
import '../state/auth_controller.dart';

/// The guided tour on the phone (Owner and Caretaker), like the old tutorial:
/// the real side menu, open, with one page lit per slide, and a short line on
/// what you can do there in a white card at the bottom. Next → Next; Back,
/// the dots and Skip any time; then "You're all set!".
///
/// The photos (assets/tour/*.png) are the app's own menu drawn at 390 × 844
/// with a sample farm; each slide's lit row is its place on that photo.
class TourSlide {
  const TourSlide(this.title, this.text, this.spot);

  /// Translation keys.
  final String title;
  final String text;

  /// The menu row on the photo (x, y, w, h at 390 × 844).
  final Rect spot;
}

const double _photoW = 390;
const double _photoH = 844;
Rect _row(double top) => Rect.fromLTWH(12, top, 296, 72);

const ownerTourPhoto = 'assets/tour/owner_menu.png';
const caretakerTourPhoto = 'assets/tour/caretaker_menu.png';

final ownerTourSlides = <TourSlide>[
  TourSlide('tourOwner1T', 'tourOwner1', _row(163)),
  TourSlide('tourOwner2T', 'tourOwner2', _row(235)),
  TourSlide('tourOwner3T', 'tourOwner3', _row(307)),
  TourSlide('tourOwner4T', 'tourOwner4', _row(379)),
  TourSlide('tourOwner5T', 'tourOwner5', _row(451)),
  TourSlide('tourOwner6T', 'tourOwner6', _row(523)),
  TourSlide('tourOwner7T', 'tourOwner7', _row(595)),
  TourSlide('tourOwner8T', 'tourOwner8', _row(667)),
];

final caretakerTourSlides = <TourSlide>[
  TourSlide('tourCt1T', 'tourCt1', _row(163)),
  TourSlide('tourCt2T', 'tourCt2', _row(235)),
  TourSlide('tourCt3T', 'tourCt3', _row(307)),
  TourSlide('tourCt4T', 'tourCt4', _row(379)),
  TourSlide('tourCt5T', 'tourCt5', _row(451)),
  TourSlide('tourCt6T', 'tourCt6', _row(523)),
  TourSlide('tourCt7T', 'tourCt7', _row(595)),
];

/// Opens the tour over the app (Settings → Take the tour, Help, after the
/// welcome screen). Finishing or skipping it is remembered on the server.
Future<void> openGuidedTour(BuildContext context, {required bool caretaker}) {
  return Navigator.of(context).push(guidedTourRoute(caretaker: caretaker));
}

/// The tour as a page (fades in), e.g. in place of the welcome screen.
Route<void> guidedTourRoute({required bool caretaker}) =>
    PageRouteBuilder<void>(
      transitionDuration: const Duration(milliseconds: 300),
      pageBuilder: (_, _, _) => GuidedTourScreen(caretaker: caretaker),
      transitionsBuilder: (_, animation, _, child) =>
          FadeTransition(opacity: animation, child: child),
    );

// Asked once per account per app start (not on every Home visit).
final Set<String> _askedTour = {};

/// Shows the tour by itself once: a new account that hasn't finished or
/// skipped it on the phone yet. Old accounts were marked as seen.
Future<void> showPhoneTourOnce(
  BuildContext context, {
  required bool caretaker,
}) async {
  final uid = context.read<AuthController?>()?.uid;
  if (uid == null || _askedTour.contains(uid)) return;
  _askedTour.add(uid);
  final api = context.read<UserApi?>();
  if (api == null) return;
  try {
    if (await api.fetchPhoneTourSeen()) return;
  } catch (_) {
    return; // No tour this time; it's still in Settings.
  }
  if (!context.mounted) return;
  await openGuidedTour(context, caretaker: caretaker);
}

/// The tour was just opened another way (after joining a farm): don't open
/// it a second time by itself on this app start.
void phoneTourAsked(BuildContext context) {
  final uid = context.read<AuthController?>()?.uid;
  if (uid != null) _askedTour.add(uid);
}

/// Remember that the tour was finished or skipped (Skip the tour on the
/// welcome screen, or the tour's own end).
Future<void> markPhoneTourSeen(BuildContext context) async {
  try {
    await context.read<UserApi?>()?.markPhoneTourSeen();
  } catch (_) {
    // Shown again next time; nothing else breaks.
  }
}

class GuidedTourScreen extends StatefulWidget {
  const GuidedTourScreen({super.key, required this.caretaker});

  final bool caretaker;

  @override
  State<GuidedTourScreen> createState() => _GuidedTourScreenState();
}

class _GuidedTourScreenState extends State<GuidedTourScreen>
    with SingleTickerProviderStateMixin {
  // The lit row breathes (as the old tutorial's ring).
  late final _glow = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 950),
  )..repeat(reverse: true);
  int _at = 0;
  int _dir = 1;
  bool _sheetIn = false;
  bool _seen = false;

  List<TourSlide> get _slides =>
      widget.caretaker ? caretakerTourSlides : ownerTourSlides;

  @override
  void initState() {
    super.initState();
    // The card slides up from the bottom (first slide only).
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => _sheetIn = true);
    });
  }

  @override
  void dispose() {
    _glow.dispose();
    super.dispose();
  }

  void _markSeen() {
    if (_seen) return;
    _seen = true;
    markPhoneTourSeen(context);
  }

  void _go(int i) {
    setState(() {
      _dir = i >= _at ? 1 : -1;
      _at = i;
    });
    if (i >= _slides.length) _markSeen();
  }

  void _close() {
    _markSeen();
    Navigator.of(context).maybePop();
  }

  @override
  Widget build(BuildContext context) {
    final done = _at >= _slides.length;
    return PopScope(
      canPop: true,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) _markSeen();
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.dark,
        child: Scaffold(
          backgroundColor: done ? AppColors.white : const Color(0xFFFAFAFA),
          body: done ? _done(context) : _slide(context),
        ),
      ),
    );
  }

  /// One slide: the menu photo (dimmed, the page lit) and the bottom card.
  Widget _slide(BuildContext context) {
    final slide = _slides[_at];
    final n = _slides.length;
    final last = _at == n - 1;
    return LayoutBuilder(
      builder: (context, box) {
        final scale = box.maxWidth / _photoW;
        // The card covers the bottom; the lit row sits in the middle of the
        // part above it (the photo moves up when the row is low).
        final seen = box.maxHeight - 300;
        final cy = slide.spot.center.dy * scale;
        final off = (cy - seen / 2).clamp(
          0.0,
          (_photoH * scale - seen).clamp(0.0, double.infinity),
        );
        final spot = Rect.fromLTWH(
          slide.spot.left * scale - 3,
          slide.spot.top * scale - off - 3,
          slide.spot.width * scale + 6,
          slide.spot.height * scale + 6,
        );
        return Stack(
          children: [
            AnimatedPositioned(
              duration: const Duration(milliseconds: 350),
              curve: const Cubic(0.2, 0.8, 0.2, 1),
              left: 0,
              top: -off,
              width: box.maxWidth,
              height: _photoH * scale,
              child: Image.asset(
                widget.caretaker ? caretakerTourPhoto : ownerTourPhoto,
                fit: BoxFit.fill,
                excludeFromSemantics: true,
              ),
            ),
            Positioned.fill(
              child: AnimatedBuilder(
                animation: _glow,
                builder: (_, _) => CustomPaint(
                  key: const Key('tourSpot'),
                  painter: _SpotPainter(spot, _glow.value),
                ),
              ),
            ),
            AnimatedPositioned(
              duration: const Duration(milliseconds: 500),
              curve: const Cubic(0.2, 0.8, 0.2, 1),
              left: 0,
              right: 0,
              bottom: _sheetIn ? 0 : -360,
              child: _card(context, slide, n, last),
            ),
          ],
        );
      },
    );
  }

  Widget _card(BuildContext context, TourSlide slide, int n, bool last) {
    final bottom = MediaQuery.paddingOf(context).bottom;
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
        boxShadow: [
          BoxShadow(
            color: Color(0x73000000),
            blurRadius: 36,
            offset: Offset(0, -16),
            spreadRadius: -14,
          ),
        ],
      ),
      padding: EdgeInsets.fromLTRB(20, 10, 20, 18 + bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: AppColors.neutral300,
                borderRadius: BorderRadius.circular(999),
              ),
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Text(
                  context.t('tourStep', {'n': _at + 1, 'm': n}).toUpperCase(),
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.6,
                    color: AppColors.emerald700,
                  ),
                ),
              ),
              GestureDetector(
                key: const Key('tourSkip'),
                behavior: HitTestBehavior.opaque,
                onTap: () => _go(n),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Text(
                    context.t('tourSkip'),
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral500,
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          // The words slide in from the side.
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 400),
            switchInCurve: const Cubic(0.2, 0.8, 0.2, 1),
            transitionBuilder: (child, animation) => FadeTransition(
              opacity: animation,
              child: SlideTransition(
                position: Tween<Offset>(
                  begin: Offset(0.08 * _dir, 0),
                  end: Offset.zero,
                ).animate(animation),
                child: child,
              ),
            ),
            layoutBuilder: (current, previous) =>
                Stack(alignment: Alignment.topLeft, children: [?current]),
            child: ConstrainedBox(
              key: ValueKey(_at),
              constraints: const BoxConstraints(minHeight: 118),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.t(slide.title),
                    style: const TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w700,
                      letterSpacing: -0.2,
                      color: AppColors.neutral900,
                    ),
                  ),
                  const SizedBox(height: 6),
                  TourWords(context.t(slide.text)),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              for (var i = 0; i < n; i++)
                GestureDetector(
                  onTap: () => _go(i),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 300),
                    margin: const EdgeInsets.symmetric(horizontal: 3),
                    width: i == _at ? 22 : 8,
                    height: 8,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(999),
                      color: i == _at
                          ? AppColors.emerald600
                          : i < _at
                          ? AppColors.emerald300
                          : AppColors.neutral300,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              if (_at > 0) ...[
                OutlinedButton(
                  key: const Key('tourBack'),
                  onPressed: () => _go(_at - 1),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.neutral700,
                    side: const BorderSide(color: AppColors.neutral300),
                    minimumSize: const Size(0, 46),
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                    textStyle: const TextStyle(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const LucideIcon(Lucide.chevronLeft, size: 16),
                      const SizedBox(width: 4),
                      Text(context.t('tourBack'), maxLines: 1),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
              ],
              Expanded(
                child: ElevatedButton(
                  key: const Key('tourNext'),
                  onPressed: () => _go(_at + 1),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.emerald600,
                    foregroundColor: AppColors.white,
                    minimumSize: const Size(0, 46),
                    elevation: 0,
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                    textStyle: const TextStyle(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Flexible(
                        child: Text(
                          context.t(last ? 'tourStart' : 'tourNext'),
                          maxLines: 1,
                          softWrap: false,
                          overflow: TextOverflow.fade,
                        ),
                      ),
                      if (!last) ...[
                        const SizedBox(width: 4),
                        const LucideIcon(Lucide.chevronRight, size: 16),
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  /// "You're all set!" — See it again, or Close.
  Widget _done(BuildContext context) {
    return SafeArea(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 84,
                height: 84,
                decoration: const BoxDecoration(
                  color: AppColors.emerald50,
                  shape: BoxShape.circle,
                ),
                alignment: Alignment.center,
                child: Container(
                  width: 56,
                  height: 56,
                  decoration: const BoxDecoration(
                    color: AppColors.emerald600,
                    shape: BoxShape.circle,
                  ),
                  alignment: Alignment.center,
                  child: const LucideIcon(
                    Lucide.check,
                    size: 26,
                    color: AppColors.white,
                    strokeWidth: 3,
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                context.t('tourDoneTitle'),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 24,
                  fontWeight: FontWeight.w700,
                  color: AppColors.neutral900,
                ),
              ),
              const SizedBox(height: 6),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 340),
                child: Text(
                  context.t('tourDoneSub'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 14,
                    color: AppColors.neutral600,
                  ),
                ),
              ),
              const SizedBox(height: 22),
              Wrap(
                alignment: WrapAlignment.center,
                spacing: 8,
                runSpacing: 8,
                children: [
                  OutlinedButton(
                    key: const Key('tourAgain'),
                    onPressed: () => _go(0),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.neutral700,
                      side: const BorderSide(color: AppColors.neutral300),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    child: Text('↺ ${context.t('tourAgain')}'),
                  ),
                  ElevatedButton(
                    key: const Key('tourClose'),
                    onPressed: _close,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.emerald600,
                      foregroundColor: AppColors.white,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    child: Text(context.t('tourClose')),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A line with its <b>…</b> parts bold (the app's own button names).
class TourWords extends StatelessWidget {
  const TourWords(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) {
    const base = TextStyle(
      fontSize: 14,
      height: 1.55,
      color: AppColors.neutral700,
    );
    final spans = <TextSpan>[];
    for (final part in text.split(RegExp(r'(?=<b>)|(?<=</b>)'))) {
      if (part.startsWith('<b>') && part.endsWith('</b>')) {
        spans.add(
          TextSpan(
            text: part.substring(3, part.length - 4),
            style: const TextStyle(
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
        );
      } else if (part.isNotEmpty) {
        spans.add(TextSpan(text: part));
      }
    }
    return Text.rich(TextSpan(style: base, children: spans));
  }
}

/// The dim over the photo with the lit row cut out, and its breathing ring
/// (white, then green growing and fading — as the old tutorial).
class _SpotPainter extends CustomPainter {
  _SpotPainter(this.spot, this.t);

  final Rect spot;
  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    final hole = RRect.fromRectAndRadius(spot, const Radius.circular(14));
    final dim = Path()
      ..fillType = PathFillType.evenOdd
      ..addRect(Offset.zero & size)
      ..addRRect(hole);
    canvas.drawPath(dim, Paint()..color = const Color(0x73000000));
    final green = 3 + 6 * t; // 3 → 9 px
    canvas.drawRRect(
      hole.inflate(2 + green / 2),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = green
        ..color = const Color(0xFF10B981).withValues(alpha: 1 - 0.78 * t),
    );
    canvas.drawRRect(
      hole.inflate(1),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.5
        ..color = AppColors.white,
    );
  }

  @override
  bool shouldRepaint(_SpotPainter old) => old.spot != spot || old.t != t;
}
