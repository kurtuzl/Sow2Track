import 'dart:math' as math;

import 'package:flutter/material.dart';

/// The login screens' green: the same brand green as the opening screen,
/// a little lighter at the top.
const authHeaderGreen = RadialGradient(
  center: Alignment(0, -0.6),
  radius: 1.3,
  colors: [Color(0xFF12A87D), Color(0xFF047857), Color(0xFF053D2F)],
  stops: [0, 0.5, 1],
);

/// Soft light drifting and faint leaves swaying at the edges of a green
/// header — a smaller version of the opening screen's. Still when the
/// phone's "Remove animations" is on.
class GreenHeaderLeaves extends StatefulWidget {
  const GreenHeaderLeaves({super.key});

  @override
  State<GreenHeaderLeaves> createState() => _GreenHeaderLeavesState();
}

class _GreenHeaderLeavesState extends State<GreenHeaderLeaves>
    with SingleTickerProviderStateMixin {
  late final _sway = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 7),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.maybeOf(context)?.disableAnimations ?? false) {
      _sway.stop();
    } else if (!_sway.isAnimating) {
      _sway.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _sway.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: RepaintBoundary(
      child: AnimatedBuilder(
        animation: _sway,
        builder: (context, _) => CustomPaint(
          painter: _LeavesPainter(Curves.easeInOut.transform(_sway.value)),
        ),
      ),
    ),
  );
}

class _LeavesPainter extends CustomPainter {
  _LeavesPainter(this.t);

  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    // The mockup's header light: a soft mint glow at the top left, drifting.
    final c = Offset(
      w * (0.13 + 0.08 * t),
      -h * 0.14 + w * 0.35 + h * 0.06 * t,
    );
    canvas.drawCircle(
      c,
      w * 0.35,
      Paint()
        ..shader = RadialGradient(
          colors: [const Color(0x366EE7B7), const Color(0x006EE7B7)],
        ).createShader(Rect.fromCircle(center: c, radius: w * 0.35)),
    );

    // A leaf in a square box (left, top, side), turned about the box's
    // (20%, 90%) point like the mockup's CSS, swaying a little.
    void drawLeaf(
      double left,
      double top,
      double side,
      double degrees,
      double alpha,
    ) {
      canvas.save();
      canvas.translate(left + side * 0.2, top + side * 0.9);
      canvas.rotate(degrees * math.pi / 180 + 0.05 * (t - 0.5));
      canvas.translate(-side * 0.2, -side * 0.9);
      canvas.scale(side / 100);
      canvas.drawPath(
        _leafPath,
        Paint()..color = Colors.white.withValues(alpha: alpha),
      );
      canvas.restore();
    }

    // Same places and sizes as the mockup's header (.obdecor.hd f1, f2, f3).
    final s1 = w * 0.20, s2 = w * 0.24, s3 = w * 0.11;
    drawLeaf(-w * 0.05, h - h * 0.04 - s1, s1, -18, 0.09);
    drawLeaf(w + w * 0.07 - s2, -h * 0.02, s2, 160, 0.09);
    drawLeaf(w - w * 0.13 - s3, h - h * 0.10 - s3, s3, -60, 0.06);
  }

  static final _leafPath = Path()
    ..moveTo(10, 90)
    ..cubicTo(10, 40, 45, 8, 92, 8)
    ..cubicTo(92, 55, 60, 92, 10, 90)
    ..close();

  @override
  bool shouldRepaint(_LeavesPainter old) => old.t != t;
}
