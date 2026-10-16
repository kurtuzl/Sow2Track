import 'lucide_icons.dart';

/// The farm: a pig shed from the front — pointed roof with trusses on
/// posts, a low wall and a barred pen gate, with a light fill in the icon's
/// own colour. Drawn like the Lucide icons (Lucide has no piggery); same
/// shape as Web's `FarmIcon`. Use it with [LucideIcon].
const farmGlyph = LucideGlyph(strokeWidth: 1.75, [
  // the roof and its trusses
  LucidePart.path('M2 11 L12 4 L22 11 Z', fill: .15),
  LucidePart.path('M6.3 8 L12 9.6 L17.7 8 M12 4 V9.6', lineWidth: 1.2),
  // posts, the low wall, the pen gate
  LucidePart.path('M4.5 11 V20.5 M19.5 11 V20.5'),
  LucidePart.path('M4.5 15 H19.5 V20.5 H4.5 Z', fill: .3),
  LucidePart.path('M10 15 V20.5 M12 15 V20.5 M14 15 V20.5', lineWidth: 1.2),
]);
