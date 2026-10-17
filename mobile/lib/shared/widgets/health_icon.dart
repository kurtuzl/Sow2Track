import 'lucide_icons.dart';

/// Health Assessment: a health chart (heart + lines) with a stethoscope.
/// Drawn like the Lucide icons (Lucide has none like it); same shape as
/// Web's `HealthIcon`. Use it with [LucideIcon].
const healthGlyph = LucideGlyph([
  // the chart: its page, a heart, two lines
  LucidePart.path('M15 4 H6.5 A2 2 0 0 0 4.5 6 V19 A2 2 0 0 0 6.5 21 H15'),
  LucidePart.path(
    'M9.2 10.6 C7.4 9.3 7.6 7.4 9 7.2 C9.8 7.1 10.3 7.7 10.4 8.1 C10.5 7.7 11 7.1 11.8 7.2 C13.2 7.4 13.4 9.3 11.6 10.6 L10.4 11.5 Z',
  ),
  LucidePart.path('M7.5 14 H12.5 M7.5 17 H12.5'),
  // the stethoscope
  LucidePart.path('M16.5 5.5 V9.5 A2 2 0 0 0 20.5 9.5 V5.5'),
  LucidePart.path('M18.5 11.5 V15.5 A2.5 2.5 0 0 1 13.5 15.5'),
  LucidePart.circle(18.5, 17.6, 1.4),
]);
