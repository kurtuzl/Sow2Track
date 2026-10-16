import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

/// Like `find.byIcon`, for the app's Lucide icons (same shapes as Web).
Finder findLucide(LucideGlyph glyph) =>
    find.byWidgetPredicate((w) => w is LucideIcon && identical(w.glyph, glyph));
