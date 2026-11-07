// GENERATED from the Web's lucide-react 1.34.0 icon shapes — the same
// icons Web shows on Tasks and the Calendar, so both apps match exactly.
// Regenerate rather than editing the shapes by hand.

import 'dart:math' as math;

import 'package:flutter/material.dart';

/// One piece of a Lucide icon (24×24 viewbox): an SVG path, circle or
/// rounded rect.
class LucidePart {
  const LucidePart.path(
    this.d, {
    this.fill = 0,
    this.line = true,
    this.lineWidth,
  }) : kind = 0,
       x = 0,
       y = 0,
       w = 0,
       h = 0,
       r = 0;
  const LucidePart.circle(
    this.x,
    this.y,
    this.r, {
    this.fill = 0,
    this.line = true,
    this.lineWidth,
  }) : kind = 1,
       d = '',
       w = 0,
       h = 0;
  const LucidePart.rect(
    this.x,
    this.y,
    this.w,
    this.h,
    this.r, {
    this.fill = 0,
    this.line = true,
    this.lineWidth,
  }) : kind = 2,
       d = '';

  final int kind;
  final String d;
  final double x, y, w, h, r;

  /// A light fill in the icon's colour (0–1, like SVG fill-opacity); 0 = none.
  final double fill;

  /// Whether its outline is drawn, and how thick (default: the icon's).
  final bool line;
  final double? lineWidth;
}

/// A Lucide icon: its pieces, drawn as round 2px strokes (or [strokeWidth]).
class LucideGlyph {
  const LucideGlyph(this.parts, {this.strokeWidth});
  final List<LucidePart> parts;
  final double? strokeWidth;
}

/// The icons Web uses (Tasks, Calendar, the menu and Settings).
abstract final class Lucide {
  /// Lucide `syringe`.
  static const syringe = LucideGlyph([
    LucidePart.path('m18 2 4 4'),
    LucidePart.path('m17 7 3-3'),
    LucidePart.path(
      'M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5',
    ),
    LucidePart.path('m9 11 4 4'),
    LucidePart.path('m5 19-3 3'),
    LucidePart.path('m14 4 6 6'),
  ]);

  /// Lucide `pill`.
  static const pill = LucideGlyph([
    LucidePart.path(
      'm10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z',
    ),
    LucidePart.path('m8.5 8.5 7 7'),
  ]);

  /// Lucide `hand`.
  static const hand = LucideGlyph([
    LucidePart.path('M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2'),
    LucidePart.path('M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2'),
    LucidePart.path('M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8'),
    LucidePart.path(
      'M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15',
    ),
  ]);

  /// Lucide `clipboard-list`.
  static const clipboardList = LucideGlyph([
    LucidePart.rect(8, 2, 8, 4, 1),
    LucidePart.path(
      'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2',
    ),
    LucidePart.path('M12 11h4'),
    LucidePart.path('M12 16h4'),
    LucidePart.path('M8 11h.01'),
    LucidePart.path('M8 16h.01'),
  ]);

  /// Lucide `clipboard-check`.
  static const clipboardCheck = LucideGlyph([
    LucidePart.rect(8, 2, 8, 4, 1),
    LucidePart.path(
      'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2',
    ),
    LucidePart.path('m9 14 2 2 4-4'),
  ]);

  /// Lucide `activity`.
  static const activity = LucideGlyph([
    LucidePart.path(
      'M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2',
    ),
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

  /// Lucide `circle-play` (Settings → Take the tour).
  static const circlePlay = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.path('M10 8 16 12 10 16Z'),
  ]);

  /// Lucide `circle-check`.
  static const circleCheck = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.path('m9 12 2 2 4-4'),
  ]);

  /// Lucide `circle-minus`.
  static const circleMinus = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.path('M8 12h8'),
  ]);

  /// Lucide `circle`.
  static const circle = LucideGlyph([LucidePart.circle(12, 12, 10)]);

  /// Lucide `square-pen`.
  static const squarePen = LucideGlyph([
    LucidePart.path(
      'M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7',
    ),
    LucidePart.path(
      'M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z',
    ),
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
  static const chevronRight = LucideGlyph([LucidePart.path('m9 18 6-6-6-6')]);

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
    LucidePart.path(
      'M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    ),
  ]);

  /// Lucide `piggy-bank`.
  static const piggyBank = LucideGlyph([
    LucidePart.path(
      'M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1z',
    ),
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
    LucidePart.path(
      'M21 10.656V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12.344',
    ),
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
    LucidePart.path(
      'M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915',
    ),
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
    LucidePart.path(
      'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0',
    ),
    LucidePart.circle(12, 10, 3),
  ]);

  /// Lucide `check`.
  static const check = LucideGlyph([LucidePart.path('M20 6 9 17l-5-5')]);

  /// Lucide `layout-grid` (sign-in "Features").
  static const layoutGrid = LucideGlyph([
    LucidePart.rect(3, 3, 7, 7, 1),
    LucidePart.rect(14, 3, 7, 7, 1),
    LucidePart.rect(14, 14, 7, 7, 1),
    LucidePart.rect(3, 14, 7, 7, 1),
  ]);

  /// Lucide `book-open` (sign-in "How to use").
  static const bookOpen = LucideGlyph([
    LucidePart.path('M12 5v16'),
    LucidePart.path(
      'M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z',
    ),
  ]);

  /// Lucide `zap` ("Automatic").
  static const zap = LucideGlyph([
    LucidePart.path(
      'M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a0.5 0.5 0 0 1 0.471 0.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a0.5 0.5 0 0 1-0.472-0.667z',
    ),
  ]);

  /// Lucide `leaf` (welcome screens' background pattern).
  static const leaf = LucideGlyph([
    LucidePart.path(
      'M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z',
    ),
    LucidePart.path('M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'),
  ]);

  /// Lucide `plus`.
  static const plus = LucideGlyph([
    LucidePart.path('M5 12h14'),
    LucidePart.path('M12 5v14'),
  ]);

  /// Lucide `sprout`.
  static const sprout = LucideGlyph([
    LucidePart.path(
      'M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3',
    ),
    LucidePart.path('M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4'),
    LucidePart.path('M5 21h14'),
  ]);

  /// Lucide `warehouse`.
  static const warehouse = LucideGlyph([
    LucidePart.path('M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11'),
    LucidePart.path(
      'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z',
    ),
    LucidePart.path('M6 13h12'),
    LucidePart.path('M6 17h12'),
  ]);

  /// Lucide `mail-x`.
  static const mailX = LucideGlyph([
    LucidePart.path(
      'M22 13V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h9',
    ),
    LucidePart.path('m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'),
    LucidePart.path('m17 17 4 4'),
    LucidePart.path('m21 17-4 4'),
  ]);

  /// Lucide `chevron-down`.
  static const chevronDown = LucideGlyph([LucidePart.path('m6 9 6 6 6-6')]);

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
    LucidePart.path(
      'M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326',
    ),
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
    LucidePart.path(
      'M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384',
    ),
  ]);

  /// Lucide `book`.
  static const book = LucideGlyph([
    LucidePart.path(
      'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20',
    ),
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
    LucidePart.path(
      'M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z',
    ),
    LucidePart.path('m15 5 4 4'),
  ]);

  /// Lucide `ellipsis` (the same dots, side by side).
  static const ellipsis = LucideGlyph([
    LucidePart.circle(12, 12, 1),
    LucidePart.circle(19, 12, 1),
    LucidePart.circle(5, 12, 1),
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

  /// Lucide `key-round`.
  static const keyRound = LucideGlyph([
    LucidePart.path(
      'M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z',
    ),
    LucidePart.circle(16.5, 7.5, 0.5),
  ]);

  /// Lucide `life-buoy`.
  static const lifeBuoy = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.path('m4.93 4.93 4.24 4.24'),
    LucidePart.path('m14.83 9.17 4.24-4.24'),
    LucidePart.path('m14.83 14.83 4.24 4.24'),
    LucidePart.path('m9.17 14.83-4.24 4.24'),
    LucidePart.circle(12, 12, 4),
  ]);

  /// Lucide `copy`.
  static const copy = LucideGlyph([
    LucidePart.rect(8, 8, 14, 14, 2),
    LucidePart.path('M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2'),
  ]);

  /// Lucide `arrow-right`.
  static const arrowRight = LucideGlyph([
    LucidePart.path('M5 12h14'),
    LucidePart.path('m12 5 7 7-7 7'),
  ]);

  /// Lucide `search`.
  static const search = LucideGlyph([
    LucidePart.path('m21 21-4.34-4.34'),
    LucidePart.circle(11, 11, 8),
  ]);

  /// Lucide `tag` — an ear tag.
  static const tag = LucideGlyph([
    LucidePart.path(
      'M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z',
    ),
    LucidePart.circle(7.5, 7.5, 0.5, fill: 1),
  ]);

  /// Lucide `scissors` — an ear notch.
  static const scissors = LucideGlyph([
    LucidePart.circle(6, 6, 3),
    LucidePart.path('M8.12 8.12 12 12'),
    LucidePart.path('M20 4 8.12 15.88'),
    LucidePart.circle(6, 18, 3),
    LucidePart.path('M14.8 14.8 20 20'),
  ]);

  /// Lucide `rotate-ccw-clock`.
  static const rotateCcwClock = LucideGlyph([
    LucidePart.path('M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8'),
    LucidePart.path('M3 3v5h5'),
    LucidePart.path('M12 7v5l4 2'),
  ]);

  /// Lucide `droplets`.
  static const droplets = LucideGlyph([
    LucidePart.path(
      'M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z',
    ),
    LucidePart.path(
      'M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97',
    ),
  ]);

  /// Lucide `fence`.
  static const fence = LucideGlyph([
    LucidePart.path('M4 3 2 5v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z'),
    LucidePart.path('M6 8h4'),
    LucidePart.path('M6 18h4'),
    LucidePart.path('m12 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z'),
    LucidePart.path('M14 8h4'),
    LucidePart.path('M14 18h4'),
    LucidePart.path('m20 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z'),
  ]);

  /// Lucide `flame` (its "t3 5.5" written out as the same Q curve).
  static const flame = LucideGlyph([
    LucidePart.path('M12 3q1 4 4 6.5Q19 12 19 15a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4'),
  ]);

  /// Lucide `circle-x`.
  static const circleX = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.path('m15 9-6 6'),
    LucidePart.path('m9 9 6 6'),
  ]);

  /// Lucide `briefcase-medical`.
  static const briefcaseMedical = LucideGlyph([
    LucidePart.path('M12 11v4'),
    LucidePart.path('M14 13h-4'),
    LucidePart.path('M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2'),
    LucidePart.path('M18 6v14'),
    LucidePart.path('M6 6v14'),
    LucidePart.rect(2, 6, 20, 14, 2),
  ]);

  /// Lucide `archive-restore`.
  static const archiveRestore = LucideGlyph([
    LucidePart.rect(2, 3, 20, 5, 1),
    LucidePart.path('M4 8v11a2 2 0 0 0 2 2h2'),
    LucidePart.path('M20 8v11a2 2 0 0 1-2 2h-2'),
    LucidePart.path('m9 15 3-3 3 3'),
    LucidePart.path('M12 12v9'),
  ]);

  /// Lucide `save`.
  static const save = LucideGlyph([
    LucidePart.path(
      'M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    ),
    LucidePart.path('M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7'),
    LucidePart.path('M7 3v4a1 1 0 0 0 1 1h7'),
  ]);

  /// Lucide `chevron-left`.
  static const chevronLeft = LucideGlyph([LucidePart.path('m15 18-6-6 6-6')]);

  /// Lucide `list-checks`.
  static const listChecks = LucideGlyph([
    LucidePart.path('M13 5h8'),
    LucidePart.path('M13 12h8'),
    LucidePart.path('M13 19h8'),
    LucidePart.path('m3 17 2 2 4-4'),
    LucidePart.path('m3 7 2 2 4-4'),
  ]);

  /// Lucide `triangle-alert`.
  static const triangleAlert = LucideGlyph([
    LucidePart.path(
      'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3',
    ),
    LucidePart.path('M12 9v4'),
    LucidePart.path('M12 17h.01'),
  ]);

  /// Lucide `user-minus`.
  static const userMinus = LucideGlyph([
    LucidePart.path('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'),
    LucidePart.circle(9, 7, 4),
    LucidePart.path('M22 11L16 11'),
  ]);

  /// Lucide `wifi-off`.
  static const wifiOff = LucideGlyph([
    LucidePart.path('M12 20h.01'),
    LucidePart.path('M8.5 16.429a5 5 0 0 1 7 0'),
    LucidePart.path('M5 12.859a10 10 0 0 1 5.17-2.69'),
    LucidePart.path('M19 12.859a10 10 0 0 0-2.007-1.523'),
    LucidePart.path('M2 8.82a15 15 0 0 1 4.177-2.643'),
    LucidePart.path('M22 8.82a15 15 0 0 0-11.288-3.764'),
    LucidePart.path('M2 2L22 22'),
  ]);

  /// Lucide `user-x`.
  static const userX = LucideGlyph([
    LucidePart.path('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'),
    LucidePart.circle(9, 7, 4),
    LucidePart.path('M17 8L22 13'),
    LucidePart.path('M22 8L17 13'),
  ]);

  /// Lucide `user-check`.
  static const userCheck = LucideGlyph([
    LucidePart.path('m16 11 2 2 4-4'),
    LucidePart.path('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'),
    LucidePart.circle(9, 7, 4),
  ]);

  /// Lucide `shield-check`.
  static const shieldCheck = LucideGlyph([
    LucidePart.path(
      'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
    ),
    LucidePart.path('m9 12 2 2 4-4'),
  ]);

  /// Lucide `heart`.
  static const heart = LucideGlyph([
    LucidePart.path(
      'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
    ),
  ]);

  /// Lucide `heart-crack`.
  static const heartCrack = LucideGlyph([
    LucidePart.path(
      'M12.409 5.824c-.702.792-1.15 1.496-1.415 2.166l2.153 2.156a.5.5 0 0 1 0 .707l-2.293 2.293a.5.5 0 0 0 0 .707L12 15',
    ),
    LucidePart.path(
      'M13.508 20.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5a5.5 5.5 0 0 1 9.591-3.677.6.6 0 0 0 .818.001A5.5 5.5 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5z',
    ),
  ]);

  /// Lucide `eye`.
  static const eye = LucideGlyph([
    LucidePart.path(
      'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0',
    ),
    LucidePart.circle(12, 12, 3),
  ]);

  /// Lucide `eye-off`.
  static const eyeOff = LucideGlyph([
    LucidePart.path(
      'M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49',
    ),
    LucidePart.path('M14.084 14.158a3 3 0 0 1-4.242-4.242'),
    LucidePart.path(
      'M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143',
    ),
    LucidePart.path('m2 2 20 20'),
  ]);

  /// Lucide `list-filter`.
  static const listFilter = LucideGlyph([
    LucidePart.path('M2 5h20'),
    LucidePart.path('M6 12h12'),
    LucidePart.path('M9 19h6'),
  ]);

  /// Lucide `refresh-cw`.
  static const refreshCw = LucideGlyph([
    LucidePart.path('M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8'),
    LucidePart.path('M21 3v5h-5'),
    LucidePart.path('M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16'),
    LucidePart.path('M8 16H3v5'),
  ]);

  /// Lucide `chevron-up`.
  static const chevronUp = LucideGlyph([LucidePart.path('m18 15-6-6-6 6')]);

  /// Lucide `hourglass`.
  static const hourglass = LucideGlyph([
    LucidePart.path('M5 22h14'),
    LucidePart.path('M5 2h14'),
    LucidePart.path(
      'M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22',
    ),
    LucidePart.path(
      'M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2',
    ),
  ]);

  /// Lucide `circle-dot`.
  static const circleDot = LucideGlyph([
    LucidePart.circle(12, 12, 10),
    LucidePart.circle(12, 12, 1),
  ]);

  /// Lucide `square`.
  static const square = LucideGlyph([LucidePart.rect(3, 3, 18, 18, 2)]);

  /// Lucide `calendar-check`.
  static const calendarCheck = LucideGlyph([
    LucidePart.path('M8 2v3'),
    LucidePart.path('M16 2v3'),
    LucidePart.rect(3, 3, 18, 18, 2),
    LucidePart.path('M3 9h18'),
    LucidePart.path('m9 15 2 2 4-4'),
  ]);

  /// Lucide `calendar-clock`.
  static const calendarClock = LucideGlyph([
    LucidePart.path('M16 14v2.2l1.6 1'),
    LucidePart.path('M16 2v3'),
    LucidePart.path(
      'M21 7.338V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h2.338',
    ),
    LucidePart.path('M3 9h5.859'),
    LucidePart.path('M8 2v3'),
    LucidePart.circle(16, 16, 6),
  ]);

  /// Lucide `calendar-plus`.
  static const calendarPlus = LucideGlyph([
    LucidePart.path('M16 18h6'),
    LucidePart.path('M16 2v3'),
    LucidePart.path('M19 15v6'),
    LucidePart.path(
      'M21 11.5V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h8.3',
    ),
    LucidePart.path('M3 9h18'),
    LucidePart.path('M8 2v3'),
  ]);

  /// Lucide `wheat`.
  static const wheat = LucideGlyph([
    LucidePart.path('M2 22 16 8'),
    LucidePart.path(
      'M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z',
    ),
    LucidePart.path(
      'M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z',
    ),
    LucidePart.path(
      'M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z',
    ),
    LucidePart.path('M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z'),
    LucidePart.path(
      'M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z',
    ),
    LucidePart.path(
      'M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z',
    ),
    LucidePart.path(
      'M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z',
    ),
  ]);

  /// Lucide `trending-down`.
  static const trendingDown = LucideGlyph([
    LucidePart.path('M16 17h6v-6'),
    LucidePart.path('m22 17-8.5-8.5-5 5L2 7'),
  ]);

  /// Lucide `trending-up`.
  static const trendingUp = LucideGlyph([
    LucidePart.path('M16 7h6v6'),
    LucidePart.path('m22 7-8.5 8.5-5-5L2 17'),
  ]);

  /// Lucide `move-right`.
  static const moveRight = LucideGlyph([
    LucidePart.path('M18 8L22 12L18 16'),
    LucidePart.path('M2 12H22'),
  ]);

  /// Lucide `sticky-note`.
  static const stickyNote = LucideGlyph([
    LucidePart.path(
      'M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z',
    ),
    LucidePart.path('M15 3v5a1 1 0 0 0 1 1h5'),
  ]);

  /// Lucide `camera`.
  static const camera = LucideGlyph([
    LucidePart.path(
      'M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z',
    ),
    LucidePart.circle(12, 13, 3),
  ]);

  /// Lucide `images`.
  static const images = LucideGlyph([
    LucidePart.path('m22 11-1.296-1.296a2.4 2.4 0 0 0-3.408 0L11 16'),
    LucidePart.path('M4 8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2'),
    LucidePart.circle(13, 7, 1),
    LucidePart.rect(8, 2, 14, 14, 2),
  ]);

  /// Lucide `image-plus`.
  static const imagePlus = LucideGlyph([
    LucidePart.path('M16 5h6'),
    LucidePart.path('M19 2v6'),
    LucidePart.path(
      'M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5',
    ),
    LucidePart.path('m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'),
    LucidePart.circle(9, 9, 2),
  ]);

  /// Lucide `image-off`.
  static const imageOff = LucideGlyph([
    LucidePart.path('M2 2L22 22'),
    LucidePart.path('M10.41 10.41a2 2 0 1 1-2.83-2.83'),
    LucidePart.path('M13.5 13.5L6 21'),
    LucidePart.path('M18 12L21 15'),
    LucidePart.path(
      'M3.59 3.59A1.99 1.99 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59',
    ),
    LucidePart.path('M21 15V5a2 2 0 0 0-2-2H9'),
  ]);

  /// Lucide `bell-off`.
  static const bellOff = LucideGlyph([
    LucidePart.path('M10.268 21a2 2 0 0 0 3.464 0'),
    LucidePart.path(
      'M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742',
    ),
    LucidePart.path('m2 2 20 20'),
    LucidePart.path('M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05'),
  ]);

  /// Lucide `scale`.
  static const scale = LucideGlyph([
    LucidePart.path('M12 3v18'),
    LucidePart.path('m19 8 3 8a5 5 0 0 1-6 0zV7'),
    LucidePart.path('M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1'),
    LucidePart.path('m5 8 3 8a5 5 0 0 1-6 0zV7'),
    LucidePart.path('M7 21h10'),
  ]);

  /// Lucide `baby`.
  static const baby = LucideGlyph([
    LucidePart.path('M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5'),
    LucidePart.path('M15 12h.01'),
    LucidePart.path(
      'M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1',
    ),
    LucidePart.path('M9 12h.01'),
  ]);

  /// Lucide `milk`.
  static const milk = LucideGlyph([
    LucidePart.path('M8 2h8'),
    LucidePart.path(
      'M9 2v2.789a4 4 0 0 1-.672 2.219l-.656.984A4 4 0 0 0 7 10.212V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.789a4 4 0 0 0-.672-2.219l-.656-.984A4 4 0 0 1 15 4.788V2',
    ),
    LucidePart.path('M7 15a6.472 6.472 0 0 1 5 0 6.47 6.47 0 0 0 5 0'),
  ]);

  /// Lucide `sparkles`.
  static const sparkles = LucideGlyph([
    LucidePart.path(
      'M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z',
    ),
    LucidePart.path('M20 2v4'),
    LucidePart.path('M22 4h-4'),
    LucidePart.circle(4, 20, 2),
  ]);

  /// Lucide `calendar-range`.
  static const calendarRange = LucideGlyph([
    LucidePart.rect(3, 3, 18, 18, 2),
    LucidePart.path('M16 2v3'),
    LucidePart.path('M3 9h18'),
    LucidePart.path('M8 2v3'),
    LucidePart.path('M17 13h-6'),
    LucidePart.path('M13 17H7'),
    LucidePart.path('M7 13h.01'),
    LucidePart.path('M17 17h.01'),
  ]);

  /// Lucide `locate-fixed`.
  static const locateFixed = LucideGlyph([
    LucidePart.path('M2 12L5 12'),
    LucidePart.path('M19 12L22 12'),
    LucidePart.path('M12 2L12 5'),
    LucidePart.path('M12 19L12 22'),
    LucidePart.circle(12, 12, 7),
    LucidePart.circle(12, 12, 3),
  ]);

  /// Lucide `file-text`.
  static const fileText = LucideGlyph([
    LucidePart.path(
      'M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z',
    ),
    LucidePart.path('M14 2v5a1 1 0 0 0 1 1h5'),
    LucidePart.path('M10 9H8'),
    LucidePart.path('M16 13H8'),
    LucidePart.path('M16 17H8'),
  ]);

  /// Lucide `lightbulb`.
  static const lightbulb = LucideGlyph([
    LucidePart.path(
      'M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5',
    ),
    LucidePart.path('M9 18h6'),
    LucidePart.path('M10 22h4'),
  ]);
}

/// Draws a [LucideGlyph] like Web's lucide-react icon (stroke 2, round caps
/// and joins), in [color] (default: the surrounding IconTheme).
class LucideIcon extends StatelessWidget {
  const LucideIcon(
    this.glyph, {
    super.key,
    this.size,
    this.color,
    this.strokeWidth = 2,
    this.semanticLabel,
  });

  final LucideGlyph glyph;

  /// Like [Icon]: the surrounding [IconTheme] size (24 when none).
  final double? size;
  final Color? color;
  final double strokeWidth;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final theme = IconTheme.of(context);
    final c = color ?? theme.color ?? Colors.black;
    final icon = SizedBox.square(
      dimension: size ?? theme.size ?? 24,
      child: CustomPaint(painter: _LucidePainter(glyph, c, strokeWidth)),
    );
    return semanticLabel == null
        ? icon
        : Semantics(label: semanticLabel, image: true, child: icon);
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
    final width = glyph.strokeWidth ?? strokeWidth;
    for (final p in glyph.parts) {
      void draw(Paint paint) {
        switch (p.kind) {
          case 0:
            canvas.drawPath(_cache.putIfAbsent(p.d, () => _parse(p.d)), paint);
          case 1:
            canvas.drawCircle(Offset(p.x, p.y), p.r, paint);
          default:
            canvas.drawRRect(
              RRect.fromRectAndRadius(
                Rect.fromLTWH(p.x, p.y, p.w, p.h),
                Radius.circular(p.r),
              ),
              paint,
            );
        }
      }

      if (p.fill > 0) {
        draw(Paint()..color = color.withValues(alpha: color.a * p.fill));
      }
      if (p.line) {
        draw(
          Paint()
            ..color = color
            ..style = PaintingStyle.stroke
            ..strokeWidth = p.lineWidth ?? width
            ..strokeCap = StrokeCap.round
            ..strokeJoin = StrokeJoin.round,
        );
      }
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_LucidePainter old) =>
      old.glyph != glyph ||
      old.color != color ||
      old.strokeWidth != strokeWidth;
}

/// A small SVG path reader (M L H V C S Q A Z, absolute and relative) —
/// enough for Lucide's shapes.
Path _parse(String d) {
  final tokens = RegExp(
    r'[MmLlHhVvCcSsQqAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?',
  ).allMatches(d).map((m) => m.group(0)!).toList();
  final path = Path();
  var i = 0;
  var cmd = 'M';
  double cx = 0, cy = 0, sx = 0, sy = 0, lcx = 0, lcy = 0;
  bool isCmd(String t) => RegExp(r'^[A-Za-z]$').hasMatch(t);
  double n() => double.parse(tokens[i++]);
  // Arc flags can be packed together ("01") — read one digit at a time.
  bool flag() {
    final t = tokens[i];
    if (t.length > 1 &&
        (t[0] == '0' || t[0] == '1') &&
        !t.startsWith('0.') &&
        !t.startsWith('1.')) {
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
