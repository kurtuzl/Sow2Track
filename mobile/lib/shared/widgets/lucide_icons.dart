// GENERATED from the Web's lucide-react 1.34.0 icon shapes — the same
// icons Web shows on Tasks and the Calendar, so both apps match exactly.
// Regenerate rather than editing the shapes by hand.

import 'dart:math' as math;

import 'package:flutter/material.dart';

/// One piece of a Lucide icon (24×24 viewbox): an SVG path, circle or
/// rounded rect.
class LucidePart {
  const LucidePart.path(this.d)
      : kind = 0, x = 0, y = 0, w = 0, h = 0, r = 0;
  const LucidePart.circle(this.x, this.y, this.r)
      : kind = 1, d = '', w = 0, h = 0;
  const LucidePart.rect(this.x, this.y, this.w, this.h, this.r)
      : kind = 2, d = '';

  final int kind;
  final String d;
  final double x, y, w, h, r;
}

/// A Lucide icon: its pieces, drawn as round 2px strokes.
class LucideGlyph {
  const LucideGlyph(this.parts);
  final List<LucidePart> parts;
}

/// The icons Web uses (Tasks, Calendar, the menu and Settings).
abstract final class Lucide {
  /// Lucide `syringe`.
  static const syringe = LucideGlyph([
    LucidePart.path('m18 2 4 4'),
    LucidePart.path('m17 7 3-3'),
    LucidePart.path('M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5'),
    LucidePart.path('m9 11 4 4'),
    LucidePart.path('m5 19-3 3'),
    LucidePart.path('m14 4 6 6'),
  ]);

  /// Lucide `pill`.
  static const pill = LucideGlyph([
    LucidePart.path('m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z'),
    LucidePart.path('m8.5 8.5 7 7'),
  ]);

  /// Lucide `hand`.
  static const hand = LucideGlyph([
    LucidePart.path('M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2'),
    LucidePart.path('M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2'),
    LucidePart.path('M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8'),
    LucidePart.path('M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15'),
  ]);

  /// Lucide `clipboard-list`.
  static const clipboardList = LucideGlyph([
    LucidePart.rect(8, 2, 8, 4, 1),
    LucidePart.path('M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'),
    LucidePart.path('M12 11h4'),
    LucidePart.path('M12 16h4'),
    LucidePart.path('M8 11h.01'),
    LucidePart.path('M8 16h.01'),
  ]);

  /// Lucide `clipboard-check`.
  static const clipboardCheck = LucideGlyph([
    LucidePart.rect(8, 2, 8, 4, 1),
    LucidePart.path('M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'),
    LucidePart.path('m9 14 2 2 4-4'),
  ]);

  /// Lucide `activity`.
  static const activity = LucideGlyph([
    LucidePart.path('M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2'),
  ]);

  /// Lucide `calendar-days`.
  static const calendarDays = LucideGlyph([
    LucidePart.path('M8 2v3'),
    LucidePart.path('M16 2v3'),
    LucidePart.rect(3, 3, 18, 18, 2),
    LucidePart.path('M3 9h18'),
    LucidePart.path('M8 13h.01'),
    LucidePart.path('M12 13h.01'),
    LucidePart.path('M16 13h.01'),
    LucidePart.path('M8 17h.01'),
    LucidePart.path('M12 17h.01'),
    LucidePart.path('M16 17h.01'),
  ]);

  /// Lucide `clock`.
  static const clock = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.path('M12 6v6l4 2'),
  ]);

  /// Lucide `stethoscope`.
  static const stethoscope = LucideGlyph([
    LucidePart.path('M11 2v2'),
    LucidePart.path('M5 2v2'),
    LucidePart.path('M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1'),
    LucidePart.path('M8 15a6 6 0 0 0 12 0v-3'),
    LucidePart.circle(20, 10, 2),
  ]);

  /// Lucide `circle-check`.
  static const circleCheck = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.path('m9 12 2 2 4-4'),
  ]);

  /// Lucide `circle`.
  static const circle = LucideGlyph([
    LucidePart.circle(12, 12, 10),
  ]);

  /// Lucide `square-pen`.
  static const squarePen = LucideGlyph([
    LucidePart.path('M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'),
    LucidePart.path('M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z'),
  ]);

  /// Lucide `trash-2`.
  static const trash2 = LucideGlyph([
    LucidePart.path('M10 11v6'),
    LucidePart.path('M14 11v6'),
    LucidePart.path('M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'),
    LucidePart.path('M3 6h18'),
    LucidePart.path('M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'),
  ]);

  /// Lucide `user`.
  static const user = LucideGlyph([
    LucidePart.path('M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2'),
    LucidePart.circle(12, 7, 4),
  ]);

  /// Lucide `chevron-right`.
  static const chevronRight = LucideGlyph([
    LucidePart.path('m9 18 6-6-6-6'),
  ]);

  /// Lucide `circle-alert`.
  static const circleAlert = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.path('M12 8L12 12'),
    LucidePart.path('M12 16L12.01 16'),
  ]);

  /// Lucide `rotate-ccw`.
  static const rotateCcw = LucideGlyph([
    LucidePart.path('M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8'),
    LucidePart.path('M3 3v5h5'),
  ]);

  /// Lucide `user-plus`.
  static const userPlus = LucideGlyph([
    LucidePart.path('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'),
    LucidePart.circle(9, 7, 4),
    LucidePart.path('M19 8L19 14'),
    LucidePart.path('M22 11L16 11'),
  ]);

  /// Lucide `layout-dashboard`.
  static const layoutDashboard = LucideGlyph([
    LucidePart.rect(3, 3, 7, 9, 1),
    LucidePart.rect(14, 3, 7, 5, 1),
    LucidePart.rect(14, 12, 7, 9, 1),
    LucidePart.rect(3, 16, 7, 5, 1),
  ]);

  /// Lucide `house`.
  static const house = LucideGlyph([
    LucidePart.path('M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8'),
    LucidePart.path('M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'),
  ]);

  /// Lucide `piggy-bank`.
  static const piggyBank = LucideGlyph([
    LucidePart.path('M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1z'),
    LucidePart.path('M16 10h.01'),
    LucidePart.path('M2 8v1a2 2 0 0 0 2 2h1'),
  ]);

  /// Lucide `calendar`.
  static const calendar = LucideGlyph([
    LucidePart.path('M8 2v3'),
    LucidePart.path('M16 2v3'),
    LucidePart.rect(3, 3, 18, 18, 2),
    LucidePart.path('M3 9h18'),
  ]);

  /// Lucide `square-check-big`.
  static const squareCheckBig = LucideGlyph([
    LucidePart.path('M21 10.656V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12.344'),
    LucidePart.path('m9 11 3 3L22 4'),
  ]);

  /// Lucide `users`.
  static const users = LucideGlyph([
    LucidePart.path('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'),
    LucidePart.path('M16 3.128a4 4 0 0 1 0 7.744'),
    LucidePart.path('M22 21v-2a4 4 0 0 0-3-3.87'),
    LucidePart.circle(9, 7, 4),
  ]);

  /// Lucide `settings`.
  static const settings = LucideGlyph([
    LucidePart.path('M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915'),
    LucidePart.circle(12, 12, 3),
  ]);

  /// Lucide `log-out`.
  static const logOut = LucideGlyph([
    LucidePart.path('m16 17 5-5-5-5'),
    LucidePart.path('M21 12H9'),
    LucidePart.path('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4'),
  ]);

  /// Lucide `map-pin`.
  static const mapPin = LucideGlyph([
    LucidePart.path('M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0'),
    LucidePart.circle(12, 10, 3),
  ]);

  /// Lucide `check`.
  static const check = LucideGlyph([
    LucidePart.path('M20 6 9 17l-5-5'),
  ]);

  /// Lucide `plus`.
  static const plus = LucideGlyph([
    LucidePart.path('M5 12h14'),
    LucidePart.path('M12 5v14'),
  ]);

  /// Lucide `sprout`.
  static const sprout = LucideGlyph([
    LucidePart.path('M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3'),
    LucidePart.path('M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4'),
    LucidePart.path('M5 21h14'),
  ]);

  /// Lucide `chevron-down`.
  static const chevronDown = LucideGlyph([
    LucidePart.path('m6 9 6 6 6-6'),
  ]);

  /// Lucide `lock`.
  static const lock = LucideGlyph([
    LucidePart.rect(3, 11, 18, 11, 2),
    LucidePart.path('M7 11V7a5 5 0 0 1 10 0v4'),
  ]);

  /// Lucide `languages`.
  static const languages = LucideGlyph([
    LucidePart.path('m5 8 6 6'),
    LucidePart.path('m4 14 6-6 2-3'),
    LucidePart.path('M2 5h12'),
    LucidePart.path('M7 2h1'),
    LucidePart.path('m22 22-5-10-5 10'),
    LucidePart.path('M14 18h6'),
  ]);

  /// Lucide `bell`.
  static const bell = LucideGlyph([
    LucidePart.path('M10.268 21a2 2 0 0 0 3.464 0'),
    LucidePart.path('M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326'),
  ]);

  /// Lucide `circle-question-mark`.
  static const circleQuestionMark = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.path('M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3'),
    LucidePart.path('M12 17h.01'),
  ]);

  /// Lucide `info`.
  static const info = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.path('M12 16v-4'),
    LucidePart.path('M12 8h.01'),
  ]);

  /// Lucide `mail`.
  static const mail = LucideGlyph([
    LucidePart.path('m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7'),
    LucidePart.rect(2, 4, 20, 16, 2),
  ]);

  /// Lucide `phone`.
  static const phone = LucideGlyph([
    LucidePart.path('M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384'),
  ]);

  /// Lucide `book`.
  static const book = LucideGlyph([
    LucidePart.path('M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20'),
  ]);

  /// Lucide `x`.
  static const x = LucideGlyph([
    LucidePart.path('M18 6 6 18'),
    LucidePart.path('m6 6 12 12'),
  ]);

  /// Lucide `archive`.
  static const archive = LucideGlyph([
    LucidePart.rect(2, 3, 20, 5, 1),
    LucidePart.path('M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8'),
    LucidePart.path('M10 12h4'),
  ]);

  /// Lucide `pencil`.
  static const pencil = LucideGlyph([
    LucidePart.path('M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z'),
    LucidePart.path('m15 5 4 4'),
  ]);

  /// Lucide `ellipsis-vertical`.
  static const ellipsisVertical = LucideGlyph([
    LucidePart.circle(12, 12, 1),
    LucidePart.circle(12, 5, 1),
    LucidePart.circle(12, 19, 1),
  ]);

  /// Lucide `menu`.
  static const menu = LucideGlyph([
    LucidePart.path('M4 5h16'),
    LucidePart.path('M4 12h16'),
    LucidePart.path('M4 19h16'),
  ]);

  /// Lucide `arrow-left`.
  static const arrowLeft = LucideGlyph([
    LucidePart.path('m12 19-7-7 7-7'),
    LucidePart.path('M19 12H5'),
  ]);

  /// Lucide `search`.
  static const search = LucideGlyph([
    LucidePart.path('m21 21-4.34-4.34'),
    LucidePart.circle(11, 11, 8),
  ]);

  /// Lucide `rotate-ccw-clock`.
  static const rotateCcwClock = LucideGlyph([
    LucidePart.path('M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8'),
    LucidePart.path('M3 3v5h5'),
    LucidePart.path('M12 7v5l4 2'),
  ]);
}

/// Draws a [LucideGlyph] like Web's lucide-react icon (stroke 2, round caps
/// and joins), in [color] (default: the surrounding IconTheme).
class LucideIcon extends StatelessWidget {
  const LucideIcon(this.glyph, {super.key, this.size = 24, this.color, this.strokeWidth = 2});

  final LucideGlyph glyph;
  final double size;
  final Color? color;
  final double strokeWidth;

  @override
  Widget build(BuildContext context) {
    final c = color ?? IconTheme.of(context).color ?? Colors.black;
    return SizedBox.square(
      dimension: size,
      child: CustomPaint(painter: _LucidePainter(glyph, c, strokeWidth)),
    );
  }
}

class _LucidePainter extends CustomPainter {
  _LucidePainter(this.glyph, this.color, this.strokeWidth);

  final LucideGlyph glyph;
  final Color color;
  final double strokeWidth;

  static final Map<String, Path> _cache = {};

  @override
  void paint(Canvas canvas, Size size) {
    final k = size.width / 24;
    canvas.save();
    canvas.scale(k);
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    for (final p in glyph.parts) {
      switch (p.kind) {
        case 0:
          canvas.drawPath(_cache.putIfAbsent(p.d, () => _parse(p.d)), paint);
        case 1:
          canvas.drawCircle(Offset(p.x, p.y), p.r, paint);
        default:
          canvas.drawRRect(
            RRect.fromRectAndRadius(Rect.fromLTWH(p.x, p.y, p.w, p.h), Radius.circular(p.r)),
            paint,
          );
      }
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_LucidePainter old) =>
      old.glyph != glyph || old.color != color || old.strokeWidth != strokeWidth;
}

/// A small SVG path reader (M L H V C S Q A Z, absolute and relative) —
/// enough for Lucide's shapes.
Path _parse(String d) {
  final tokens = RegExp(r'[MmLlHhVvCcSsQqAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?')
      .allMatches(d)
      .map((m) => m.group(0)!)
      .toList();
  final path = Path();
  var i = 0;
  var cmd = 'M';
  double cx = 0, cy = 0, sx = 0, sy = 0, lcx = 0, lcy = 0;
  bool isCmd(String t) => RegExp(r'^[A-Za-z]$').hasMatch(t);
  double n() => double.parse(tokens[i++]);
  // Arc flags can be packed together ("01") — read one digit at a time.
  bool flag() {
    final t = tokens[i];
    if (t.length > 1 && (t[0] == '0' || t[0] == '1') && !t.startsWith('0.') && !t.startsWith('1.')) {
      tokens[i] = t.substring(1);
      return t[0] == '1';
    }
    i++;
    return t == '1';
  }

  while (i < tokens.length) {
    if (isCmd(tokens[i])) cmd = tokens[i++];
    final rel = cmd == cmd.toLowerCase();
    final ox = rel ? cx : 0.0, oy = rel ? cy : 0.0;
    switch (cmd.toUpperCase()) {
      case 'M':
        cx = ox + n();
        cy = oy + n();
        path.moveTo(cx, cy);
        sx = cx;
        sy = cy;
        cmd = rel ? 'l' : 'L';
      case 'L':
        cx = ox + n();
        cy = oy + n();
        path.lineTo(cx, cy);
      case 'H':
        cx = ox + n();
        path.lineTo(cx, cy);
      case 'V':
        cy = oy + n();
        path.lineTo(cx, cy);
      case 'C':
        final x1 = ox + n(), y1 = oy + n(), x2 = ox + n(), y2 = oy + n();
        cx = ox + n();
        cy = oy + n();
        path.cubicTo(x1, y1, x2, y2, cx, cy);
        lcx = x2;
        lcy = y2;
      case 'S':
        final x1 = 2 * cx - lcx, y1 = 2 * cy - lcy;
        final x2 = ox + n(), y2 = oy + n();
        cx = ox + n();
        cy = oy + n();
        path.cubicTo(x1, y1, x2, y2, cx, cy);
        lcx = x2;
        lcy = y2;
      case 'Q':
        final x1 = ox + n(), y1 = oy + n();
        cx = ox + n();
        cy = oy + n();
        path.quadraticBezierTo(x1, y1, cx, cy);
      case 'A':
        final rx = n(), ry = n(), rot = n();
        final large = flag(), sweep = flag();
        cx = ox + n();
        cy = oy + n();
        path.arcToPoint(
          Offset(cx, cy),
          radius: Radius.elliptical(rx, ry),
          rotation: rot * math.pi / 180,
          largeArc: large,
          clockwise: sweep,
        );
      case 'Z':
        path.close();
        cx = sx;
        cy = sy;
      default:
        i++;
    }
    if (cmd.toUpperCase() != 'C' && cmd.toUpperCase() != 'S') {
      lcx = cx;
      lcy = cy;
    }
  }
  return path;
}
