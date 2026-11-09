import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/app_colors.dart';
import '../../core/pens.dart';
import '../../i18n/t.dart';
import '../../state/auth_controller.dart';
import '../../state/boar_controller.dart';
import '../../state/breeding_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/sow_controller.dart';
import 'lucide_icons.dart';
import 'menu_select.dart';

/// The farm's pens from what's already loaded: the Owner's sows and boars,
/// or (a caretaker) the farm's sows. Empty when none are recorded (or in a
/// test with no controllers).
List<String> farmPensOf(BuildContext context) {
  try {
    final auth = context.read<AuthController>();
    if (auth.isCaretaker) {
      return farmPens(context.read<MyHomeController>().sows.where((s) => !s.archived).map((s) => s.pen));
    }
    final sows = context.read<SowController>().activeSows.map((s) => s.pen);
    List<String?> boars = const [];
    try {
      boars = context.read<BoarController>().activeBoars.map((b) => b.pen).toList();
    } catch (_) {}
    return farmPens([...sows, ...boars]);
  } catch (_) {
    return const [];
  }
}

/// Her pen now ('' when none, or not loaded).
String sowPenOf(BuildContext context, String sowId) {
  try {
    final auth = context.read<AuthController>();
    final sows = auth.isCaretaker ? context.read<MyHomeController>().sows : context.read<SowController>().sows;
    for (final s in sows) {
      if (s.id == sowId) return s.pen;
    }
  } catch (_) {}
  return '';
}

/// A pen changed on the server (a move): the sows (and her cycles) again,
/// quietly, so every card and list shows it.
void refreshPens(BuildContext context) {
  try {
    final auth = context.read<AuthController>();
    if (auth.isCaretaker) {
      context.read<MyHomeController>().load(silent: true);
    } else {
      context.read<SowController>().load(silent: true);
      context.read<BreedingController>().load(silent: true);
    }
  } catch (_) {}
}

// Per-device conveniences (work without storage). Same as Web.
const _groupKey = 'sow2track.groupByPen';
Future<bool> loadGroupByPen() async {
  try {
    return (await SharedPreferences.getInstance()).getString(_groupKey) != 'off';
  } catch (_) {
    return true;
  }
}

Future<void> saveGroupByPen(bool on) async {
  try {
    await (await SharedPreferences.getInstance()).setString(_groupKey, on ? 'on' : 'off');
  } catch (_) {}
}

Future<String> loadPenFilter(String page) async {
  try {
    return (await SharedPreferences.getInstance()).getString('sow2track.penFilter.$page') ?? '';
  } catch (_) {
    return '';
  }
}

Future<void> savePenFilter(String page, String value) async {
  try {
    await (await SharedPreferences.getInstance()).setString('sow2track.penFilter.$page', value);
  } catch (_) {}
}

/// "Which pen is she in now?" / "Which pen does she go back to?" —
/// optional: the farm's pens, "— Keep her pen —" (''), or a new one typed.
/// Used in Mark as moved, her litter's end and Pregnancy lost. Same as Web.
class PenPickField extends StatefulWidget {
  const PenPickField({
    super.key,
    required this.label,
    required this.pens,
    required this.current,
    required this.initial,
    required this.onChanged,
    this.hint,
  });

  final String label;
  final String? hint;
  final List<String> pens;

  /// Her pen now — "Keep {pen}".
  final String current;

  /// '' = keep her pen.
  final String initial;
  final ValueChanged<String> onChanged;

  @override
  State<PenPickField> createState() => _PenPickFieldState();
}

class _PenPickFieldState extends State<PenPickField> {
  static const _newValue = '__new';
  late String _value = widget.initial;
  late bool _typing = widget.initial.isNotEmpty && !widget.pens.contains(widget.initial);
  final _typed = TextEditingController();

  @override
  void dispose() {
    _typed.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('penPickField'),
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.emerald50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.emerald100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text.rich(
            TextSpan(
              text: widget.label,
              children: [
                TextSpan(
                  text: ' (${context.t('optional')})',
                  style: const TextStyle(fontWeight: FontWeight.w400, color: AppColors.neutral400),
                ),
              ],
            ),
            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral800),
          ),
          const SizedBox(height: 6),
          MenuSelect(
            key: const Key('penPickSelect'),
            value: _typing ? _newValue : _value,
            options: [
              MenuOption(
                value: '',
                label: widget.current.isEmpty
                    ? context.t('penKeepNone')
                    : context.t('penKeep', {'pen': widget.current}),
                muted: true,
              ),
              for (final (i, p) in widget.pens.indexed)
                MenuOption(value: p, label: p, icon: Lucide.mapPin, dividerBefore: i == 0),
              MenuOption(
                value: _newValue,
                label: context.t('penNewOption'),
                icon: Lucide.plus,
                iconColor: AppColors.emerald600,
                dividerBefore: true,
              ),
            ],
            onChanged: (v) => setState(() {
              if (v == _newValue) {
                _typing = true;
                _value = _typed.text.trim();
              } else {
                _typing = false;
                _value = v;
              }
              widget.onChanged(_value);
            }),
          ),
          if (_typing) ...[
            const SizedBox(height: 8),
            TextField(
              key: const Key('penPickNew'),
              controller: _typed,
              autofocus: true,
              maxLength: 100,
              decoration: InputDecoration(
                hintText: context.t('penNewPlaceholder'),
                counterText: '',
                isDense: true,
                filled: true,
                fillColor: AppColors.white,
              ),
              onChanged: (v) {
                _value = v.trim();
                widget.onChanged(_value);
              },
            ),
          ],
          if (widget.hint != null) ...[
            const SizedBox(height: 6),
            Text(widget.hint!, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
          ],
        ],
      ),
    );
  }
}

/// The farm's pens to tap under the "Pen / cage" field of Add / Edit sow and
/// boar — so "pen2" and "Pen 2" don't become two pens. Same as Web.
class PenSuggestions extends StatelessWidget {
  const PenSuggestions({super.key, required this.typed, required this.pens, required this.onPick});

  final String typed;
  final List<String> pens;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) {
    if (pens.isEmpty) return const SizedBox.shrink();
    final t = typed.trim();
    final same = t.isEmpty ? null : samePen(t, pens);
    final shown = suggestPens(typed, pens);
    return Padding(
      key: const Key('penSuggestions'),
      padding: const EdgeInsets.only(top: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t(t.isNotEmpty && same == null && shown.isNotEmpty ? 'penSuggestMatch' : 'penSuggestTitle'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
          const SizedBox(height: 4),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final p in shown.isNotEmpty ? shown : pens)
                Material(
                  color: same == p ? AppColors.emerald50 : AppColors.white,
                  shape: StadiumBorder(
                    side: BorderSide(color: same == p ? AppColors.emerald500 : AppColors.neutral200),
                  ),
                  child: InkWell(
                    customBorder: const StadiumBorder(),
                    onTap: () => onPick(p),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      child: Text(
                        p,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: same == p ? FontWeight.w600 : FontWeight.w400,
                          color: same == p ? AppColors.emerald700 : AppColors.neutral700,
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
          if (same != null && same != t) ...[
            const SizedBox(height: 4),
            Text(
              context.t('penSavedAs', {'pen': same}),
              key: const Key('penSavedAs'),
              style: const TextStyle(fontSize: 12, color: AppColors.amber700),
            ),
          ] else if (t.isNotEmpty && same == null && shown.isEmpty) ...[
            const SizedBox(height: 4),
            Text(context.t('penNewPen', {'pen': t}), style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
          ],
        ],
      ),
    );
  }
}

/// "📍 Pen [All pens ▾]" — nothing when no sow (or boar) has a pen.
class PenFilter extends StatelessWidget {
  const PenFilter({super.key, required this.pens, required this.value, required this.onChanged, this.showWithoutPens = false});

  /// Show it even when none of these items has a pen (the farm uses pens).
  final bool showWithoutPens;

  /// Every pen of the items on the page ('' for "no pen").
  final List<String?> pens;
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final list = farmPens(pens);
    if (list.isEmpty && !showWithoutPens) return const SizedBox.shrink();
    // How many are in each pen (and with none). Same as Web.
    int countOf(String filter) => pens.where((p) => inPen(p, filter)).length;
    final noneCount = countOf(noPen);
    final current = value.isEmpty || value == noPen || list.contains(value) ? value : '';
    final picked = current.isEmpty
        ? context.t('penFilterAll')
        : current == noPen
        ? context.t('penNone')
        : current;
    PopupMenuItem<String> row(String v, String label, int count, {bool pin = false, bool muted = false}) {
      final on = current == v;
      return PopupMenuItem<String>(
        key: Key('penFilterOption-${v.isEmpty ? 'all' : v == noPen ? 'none' : v}'),
        value: v,
        height: 40,
        child: Row(
          children: [
            SizedBox(
              width: 18,
              child: on ? const LucideIcon(Lucide.check, size: 16, color: AppColors.emerald600) : null,
            ),
            const SizedBox(width: 6),
            if (pin) ...[
              LucideIcon(Lucide.mapPin, size: 16, color: on ? AppColors.emerald600 : AppColors.neutral400),
              const SizedBox(width: 8),
            ],
            Expanded(
              child: Text(
                label,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: on ? FontWeight.w600 : FontWeight.w400,
                  color: on ? AppColors.emerald800 : muted ? AppColors.neutral500 : AppColors.neutral800,
                ),
              ),
            ),
            const SizedBox(width: 8),
            Text('$count', style: TextStyle(fontSize: 12, color: on ? AppColors.emerald700 : AppColors.neutral400)),
          ],
        ),
      );
    }

    return Row(
      key: const Key('penFilter'),
      mainAxisSize: MainAxisSize.min,
      children: [
        const LucideIcon(Lucide.mapPin, size: 16, color: AppColors.neutral400),
        const SizedBox(width: 6),
        Text(context.t('penFilterLabel'), style: const TextStyle(fontSize: 14, color: AppColors.neutral700)),
        const SizedBox(width: 8),
        Flexible(
          child: PopupMenuButton<String>(
            key: const Key('penFilterSelect'),
            onSelected: onChanged,
            position: PopupMenuPosition.under,
            color: AppColors.white,
            elevation: 6,
            constraints: const BoxConstraints(minWidth: 220, maxWidth: 280),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: const BorderSide(color: AppColors.neutral200),
            ),
            itemBuilder: (_) => [
              // Built on tap: tRead (a tap may not listen for language changes).
              row('', context.tRead('penFilterAll'), pens.length),
              const PopupMenuDivider(height: 8),
              for (final p in list) row(p, p, countOf(p), pin: true),
              if (noneCount > 0) ...[
                const PopupMenuDivider(height: 8),
                row(noPen, context.tRead('penNone'), noneCount, muted: true),
              ],
            ],
            // The button: green while a pen is picked.
            child: Container(
              constraints: const BoxConstraints(minWidth: 130),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: current.isEmpty ? AppColors.white : AppColors.emerald50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: current.isEmpty ? AppColors.neutral300 : AppColors.emerald500),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Flexible(
                    child: Text(
                      picked,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: current.isEmpty ? FontWeight.w400 : FontWeight.w600,
                        color: current.isEmpty ? AppColors.neutral900 : AppColors.emerald800,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  const LucideIcon(Lucide.chevronDown, size: 16, color: AppColors.neutral400),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// "Group by pen" — a small switch for the sow and boar lists.
class GroupByPenSwitch extends StatelessWidget {
  const GroupByPenSwitch({super.key, required this.on, required this.onChanged});

  final bool on;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      key: const Key('groupByPen'),
      borderRadius: BorderRadius.circular(10),
      onTap: () => onChanged(!on),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(
            height: 24,
            child: Switch(
              value: on,
              onChanged: onChanged,
              activeTrackColor: AppColors.emerald600,
              materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
            ),
          ),
          const SizedBox(width: 4),
          Text(context.t('groupByPen'), style: const TextStyle(fontSize: 14, color: AppColors.neutral700)),
        ],
      ),
    );
  }
}

/// A pen's heading in a grouped list: "PEN 2 (3)" — "NO PEN" last.
class PenGroupHeader extends StatelessWidget {
  const PenGroupHeader({super.key, required this.pen, required this.count});

  final String pen;
  final int count;

  @override
  Widget build(BuildContext context) {
    return Padding(
      key: const Key('penGroup'),
      padding: const EdgeInsets.only(top: 8, bottom: 6),
      child: Row(
        children: [
          const LucideIcon(Lucide.mapPin, size: 16, color: AppColors.emerald600),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              (pen.isEmpty ? context.t('penNone') : pen).toUpperCase(),
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                letterSpacing: 0.6,
                color: AppColors.neutral700,
              ),
            ),
          ),
          const SizedBox(width: 6),
          Text('($count)', style: const TextStyle(fontSize: 13, color: AppColors.neutral400)),
        ],
      ),
    );
  }
}

/// "📍 Pen 2" on a card — nothing when the farm has no pens.
class PenTag extends StatelessWidget {
  const PenTag({super.key, required this.pen, required this.farmHasPens});

  final String? pen;
  final bool farmHasPens;

  @override
  Widget build(BuildContext context) {
    if (!farmHasPens) return const SizedBox.shrink();
    final p = (pen ?? '').trim();
    return Padding(
      key: const Key('penTag'),
      padding: const EdgeInsets.only(top: 2),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const LucideIcon(Lucide.mapPin, size: 14, color: AppColors.emerald600),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              p.isEmpty ? context.t('penNone') : p,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.neutral600),
            ),
          ),
        ],
      ),
    );
  }
}
