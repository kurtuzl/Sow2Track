import 'package:flutter/material.dart';

import '../../core/motion.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';
import 'scroll_hint.dart';

/// The prototype's modal pattern: a `rounded-t-3xl` bottom sheet with a sticky
/// header (title + close) and a scrollable body, capped at 90% of the screen.
Future<T?> showAppBottomSheet<T>(
  BuildContext context, {
  required String title,
  required Widget child,
}) {
  return showModalBottomSheet<T>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (sheetContext) {
      final media = MediaQuery.of(sheetContext);
      return Padding(
        padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: media.size.height * 0.9),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                decoration: const BoxDecoration(
                  border: Border(
                    bottom: BorderSide(color: AppColors.neutral200),
                  ),
                ),
                padding: const EdgeInsets.fromLTRB(24, 14, 12, 14),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        title,
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(sheetContext).pop(),
                      icon: const LucideIcon(
                        Lucide.x,
                        size: 20,
                        color: AppColors.neutral600,
                      ),
                    ),
                  ],
                ),
              ),
              // Its body scrolls, with "↓ More below" while there's more
              // (same as Web's windows).
              Flexible(child: _SheetBody(child: child)),
            ],
          ),
        ),
      );
    },
  );
}

/// The sheet's scrolling body with the "↓ More below" hint.
class _SheetBody extends StatefulWidget {
  const _SheetBody({required this.child});

  final Widget child;

  @override
  State<_SheetBody> createState() => _SheetBodyState();
}

class _SheetBodyState extends State<_SheetBody> {
  final _scroll = ScrollController();

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ScrollHint(
      controller: _scroll,
      child: SingleChildScrollView(
        controller: _scroll,
        padding: const EdgeInsets.all(24),
        child: widget.child,
      ),
    );
  }
}
