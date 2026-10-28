import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

/// What kind of message: green ✓ (done), red (a problem), blue (for your
/// info), amber (careful). Same four as Web's toasts.
enum SnackTone { success, error, info, warning }

OverlayEntry? _current;

/// Messages on screen (inserted and not yet removed).
final Set<OverlayEntry> _live = {};

void _remove(OverlayEntry entry) {
  if (_live.remove(entry)) entry.remove();
  if (identical(_current, entry)) _current = null;
}

/// A short message at the top, just under the app bar — the same look as
/// Web's toasts: a light tinted box with an icon and ✕, gone after a few
/// seconds (or swipe it away). [isError] is the same as
/// `tone: SnackTone.error`; with neither, it's a success.
///
/// [actionLabel] / [onAction]: one button on the message (e.g. "Add a
/// note"); tapping it closes the message and runs [onAction].
/// [secondLabel] / [onSecond]: a second, plainer one (Undo + "Breed her").
/// [long]: stays 10 seconds (Undo — time to notice the mistake), like Web.
void showSnack(
  BuildContext context,
  String message, {
  bool isError = false,
  SnackTone? tone,
  String? actionLabel,
  VoidCallback? onAction,
  String? secondLabel,
  VoidCallback? onSecond,
  bool long = false,
}) {
  final overlay = Overlay.maybeOf(context, rootOverlay: true);
  if (overlay == null) return;
  showSnackIn(
    overlay,
    message,
    tone: tone ?? (isError ? SnackTone.error : SnackTone.success),
    actionLabel: actionLabel,
    onAction: onAction,
    secondLabel: secondLabel,
    onSecond: onSecond,
    long: long,
  );
}

/// [showSnack] on an overlay taken earlier (for after an await, when the
/// screen that asked may already be gone).
void showSnackIn(
  OverlayState overlay,
  String message, {
  SnackTone tone = SnackTone.success,
  String? actionLabel,
  VoidCallback? onAction,
  String? secondLabel,
  VoidCallback? onSecond,
  bool long = false,
}) {
  // One at a time: a new message replaces the one showing.
  final previous = _current;
  if (previous != null) _remove(previous);
  late final OverlayEntry entry;
  entry = OverlayEntry(
    builder: (_) => _Toast(
      message: message,
      tone: tone,
      onClose: () => _remove(entry),
      actionLabel: actionLabel,
      onAction: onAction,
      secondLabel: secondLabel,
      onSecond: onSecond,
      long: long,
    ),
  );
  _current = entry;
  _live.add(entry);
  overlay.insert(entry);
}

class _Toast extends StatefulWidget {
  const _Toast({
    required this.message,
    required this.tone,
    required this.onClose,
    this.actionLabel,
    this.onAction,
    this.secondLabel,
    this.onSecond,
    this.long = false,
  });

  final String message;
  final SnackTone tone;
  final VoidCallback onClose;
  final String? actionLabel;
  final VoidCallback? onAction;
  final String? secondLabel;
  final VoidCallback? onSecond;
  final bool long;

  @override
  State<_Toast> createState() => _ToastState();
}

class _ToastState extends State<_Toast> with SingleTickerProviderStateMixin {
  late final AnimationController _in = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 200),
  )..forward();
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    // Errors stay a little longer — there's more to read.
    // A button stays a little longer too — time to tap it.
    _timer = Timer(
      Duration(
        seconds: widget.long
            ? 10
            : widget.tone == SnackTone.error || widget.onAction != null
            ? 6
            : 4,
      ),
      widget.onClose,
    );
  }

  @override
  void dispose() {
    _timer?.cancel();
    _in.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final (
      Color bg,
      Color border,
      Color fg,
      Color iconColor,
      LucideGlyph icon,
    ) = switch (widget.tone) {
      SnackTone.success => (
        AppColors.emerald50,
        AppColors.emerald200,
        AppColors.emerald800,
        AppColors.emerald600,
        Lucide.circleCheck,
      ),
      SnackTone.error => (
        AppColors.red50,
        AppColors.red200,
        AppColors.red700,
        AppColors.red600,
        Lucide.circleAlert,
      ),
      SnackTone.info => (
        AppColors.blue50,
        AppColors.blue200,
        AppColors.blue800,
        AppColors.blue600,
        Lucide.info,
      ),
      SnackTone.warning => (
        AppColors.amber50,
        AppColors.amber200,
        AppColors.amber900,
        AppColors.amber600,
        Lucide.triangleAlert,
      ),
    };
    final top = MediaQuery.paddingOf(context).top + kToolbarHeight + 8;
    return Positioned(
      top: top,
      left: 12,
      right: 12,
      child: SafeArea(
        top: false,
        child: FadeTransition(
          opacity: _in,
          child: SlideTransition(
            position: Tween(
              begin: const Offset(0, -0.3),
              end: Offset.zero,
            ).animate(_in),
            child: Dismissible(
              key: const Key('appToast'),
              direction: DismissDirection.up,
              onDismissed: (_) => widget.onClose(),
              child: Material(
                key: Key('appToast-${widget.tone.name}'),
                color: bg,
                elevation: 3,
                shadowColor: const Color(0x22000000),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                  side: BorderSide(color: border),
                ),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 10, 4, 10),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(top: 1),
                        child: LucideIcon(icon, size: 20, color: iconColor),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Padding(
                          padding: const EdgeInsets.only(top: 2),
                          child: Text(
                            widget.message,
                            style: TextStyle(
                              fontSize: 14,
                              height: 1.35,
                              fontWeight: FontWeight.w500,
                              color: fg,
                            ),
                          ),
                        ),
                      ),
                      if (widget.actionLabel != null && widget.onAction != null)
                        TextButton(
                          key: const Key('appToastAction'),
                          onPressed: () {
                            widget.onClose();
                            widget.onAction!();
                          },
                          style: TextButton.styleFrom(
                            foregroundColor: fg,
                            minimumSize: const Size(0, 28),
                            padding: const EdgeInsets.symmetric(horizontal: 8),
                            textStyle: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          child: Text(widget.actionLabel!),
                        ),
                      if (widget.secondLabel != null && widget.onSecond != null)
                        TextButton(
                          key: const Key('appToastSecond'),
                          onPressed: () {
                            widget.onClose();
                            widget.onSecond!();
                          },
                          style: TextButton.styleFrom(
                            foregroundColor: fg,
                            minimumSize: const Size(0, 28),
                            padding: const EdgeInsets.symmetric(horizontal: 8),
                            textStyle: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          child: Text(widget.secondLabel!),
                        ),
                      SizedBox(
                        width: 32,
                        height: 28,
                        child: IconButton(
                          key: const Key('appToastClose'),
                          padding: EdgeInsets.zero,
                          iconSize: 16,
                          tooltip: MaterialLocalizations.of(context)
                              .closeButtonTooltip,
                          onPressed: widget.onClose,
                          icon: LucideIcon(
                            Lucide.x,
                            color: fg.withValues(alpha: 0.7),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
