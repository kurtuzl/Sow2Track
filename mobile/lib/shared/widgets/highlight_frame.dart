import 'dart:async';

import 'package:flutter/material.dart';

import 'rise_in.dart';

import '../../core/app_colors.dart';
import '../../core/motion.dart';

/// "This is what you just did": after a save, the card(s) it made or moved
/// are marked here by key (e.g. `sow:<id>`) with a small tag ("✓ Just
/// added", "✓ Moved here" …). Any [HighlightFrame] with that [markKey]
/// lights up, wherever it is — so a form only says what it saved, and the
/// list it lands on shows it. Same as Web's `useFlash`.
class JustDone {
  JustDone._();

  /// Key → its tag and when it was marked. Old ones are dropped on the next
  /// mark (no timer, so nothing is left running).
  static final ValueNotifier<Map<String, ({String tag, DateTime at})>> marks =
      ValueNotifier(const {});

  /// How long a mark stays (the outline's own time).
  static const duration = Duration(seconds: 3);

  static void mark(Iterable<String> keys, String tag) {
    final list = keys.toList();
    if (list.isEmpty) return;
    final now = DateTime.now();
    marks.value = {
      for (final e in marks.value.entries)
        if (now.difference(e.value.at) < duration) e.key: e.value,
      for (final k in list) k: (tag: tag, at: now),
    };
  }

  /// [key]'s tag while its mark is fresh.
  static String? tagOf(String key) {
    final m = marks.value[key];
    if (m == null || DateTime.now().difference(m.at) >= duration) return null;
    return m.tag;
  }

  static String sow(String id) => 'sow:$id';
  static String boar(String id) => 'boar:$id';
  static String task(String id) => 'task:$id';
  static String record(String id) => 'record:$id';
  static String invite(String email) => 'invite:${email.trim().toLowerCase()}';
}

/// Outlines [child] in green for a few seconds and scrolls it into view —
/// "this is the one you came for" (a task card when you come back to Tasks,
/// a sow's card after "View all sows", a plan opened from Tasks), or, with
/// [markKey], "this is what you just did" with its tag from [JustDone].
class HighlightFrame extends StatefulWidget {
  const HighlightFrame({
    super.key,
    this.on = false,
    required this.child,
    this.radius = 16,
    this.markKey,
  });

  /// Highlight it (when this turns on, it outlines and scrolls again).
  final bool on;
  final Widget child;
  final double radius;

  /// Lights up (with its tag) when [JustDone] marks this key.
  final String? markKey;

  @override
  State<HighlightFrame> createState() => _HighlightFrameState();
}

class _HighlightFrameState extends State<HighlightFrame> {
  bool _lit = false;
  String? _tag;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    if (widget.on) _light();
    JustDone.marks.addListener(_onMarks);
    // Marked before this card was built (it just moved to this list).
    final tag = widget.markKey == null ? null : JustDone.tagOf(widget.markKey!);
    if (tag != null) {
      _tag = tag;
      _light();
    }
  }

  @override
  void didUpdateWidget(HighlightFrame old) {
    super.didUpdateWidget(old);
    if (widget.on && !old.on) _light();
    if (widget.markKey != old.markKey) _onMarks();
  }

  void _onMarks() {
    final key = widget.markKey;
    if (key == null) return;
    final tag = JustDone.tagOf(key);
    if (tag != null && tag != _tag) {
      if (mounted) setState(() => _tag = tag);
      _light();
    }
  }

  void _light() {
    _lit = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      Scrollable.ensureVisible(
        context,
        duration: const Duration(milliseconds: 400),
        alignment: 0.2,
      );
    });
    _timer?.cancel();
    _timer = Timer(
      _tag != null ? JustDone.duration : const Duration(milliseconds: 2500),
      () {
        if (mounted) {
          setState(() {
            _lit = false;
            _tag = null;
          });
        }
      },
    );
  }

  @override
  void dispose() {
    JustDone.marks.removeListener(_onMarks);
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final frame = AnimatedContainer(
      key: _lit ? const Key('highlightFrameLit') : null,
      duration: motionMedium,
      curve: calmEase,
      foregroundDecoration: BoxDecoration(
        borderRadius: BorderRadius.circular(widget.radius),
        border: Border.all(
          color: _lit ? AppColors.emerald500 : Colors.transparent,
          width: 2,
        ),
      ),
      child: widget.child,
    );
    final tag = _lit ? _tag : null;
    // Always the same Stack, so the card inside is never rebuilt when the
    // tag comes or goes (a half-typed note stays).
    return Stack(
      clipBehavior: Clip.none,
      children: [
        frame,
        // An empty tag: just the outline ("here she is" — back from her page).
        if (tag != null && tag.isNotEmpty)
          Positioned(
            top: -9,
            right: 12,
            child: IgnorePointer(
              // The tag pops in (core/motion.dart).
              child: RiseIn(
                child: Container(
                  key: const Key('justDoneTag'),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 2,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.emerald600,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    tag,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: AppColors.white,
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
