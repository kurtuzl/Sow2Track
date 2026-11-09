import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'lucide_icons.dart';

// "Short list" — a page shows one short row per sow instead of her full
// card; tapping a row opens her real card (one at a time). Remembered on
// this device, per page; off unless switched on. Same as Web.

const _tipKey = 'sow2track.shortListTip';

/// A page's Short list: on/off (remembered), which sow's card is open, and
/// the one-time tip.
class ShortListModel extends ChangeNotifier {
  ShortListModel(this.page);

  /// 'sows' / 'boars' / 'farmSows' / 'gestation' / 'health'.
  final String page;

  bool _on = false;
  bool _tipSeen = true;
  String? _openId;

  bool get on => _on;
  String? get openId => _openId;
  bool get showTip => _on && !_tipSeen;

  Future<void> load() async {
    try {
      final p = await SharedPreferences.getInstance();
      _on = p.getString('sow2track.shortList.$page') == 'on';
      _tipSeen = p.getString(_tipKey) == 'seen';
      notifyListeners();
    } catch (_) {}
  }

  void setOn(bool on) {
    _on = on;
    _openId = null;
    notifyListeners();
    SharedPreferences.getInstance()
        .then(
          (p) => p.setString('sow2track.shortList.$page', on ? 'on' : 'off'),
        )
        .ignore();
  }

  /// Tap a row: open her card (closing any other); tap again: close it.
  void toggle(String id) {
    _openId = _openId == id ? null : id;
    notifyListeners();
  }

  void close() {
    _openId = null;
    notifyListeners();
  }

  void dismissTip() {
    _tipSeen = true;
    notifyListeners();
    SharedPreferences.getInstance()
        .then((p) => p.setString(_tipKey, 'seen'))
        .ignore();
  }
}

/// The "Short list" switch — same look as "Group by pen".
class ShortListSwitch extends StatelessWidget {
  const ShortListSwitch({super.key, required this.on, required this.onChanged});

  final bool on;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      key: const Key('shortList'),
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
          Text(
            context.t('shortList'),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral700),
          ),
        ],
      ),
    );
  }
}

/// Shown once, the first time Short list is on.
class ShortListTip extends StatelessWidget {
  const ShortListTip({super.key, required this.onOk, this.boars = false});

  final VoidCallback onOk;
  final bool boars;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('shortListTip'),
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.fromLTRB(12, 6, 6, 6),
      decoration: BoxDecoration(
        color: AppColors.blue50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.blue200),
      ),
      child: Row(
        children: [
          const LucideIcon(Lucide.info, size: 16, color: AppColors.blue800),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              context.t(boars ? 'shortListTipBoar' : 'shortListTip'),
              style: const TextStyle(fontSize: 13, color: AppColors.blue800),
            ),
          ),
          TextButton(
            key: const Key('shortListTipOk'),
            onPressed: onOk,
            style: TextButton.styleFrom(
              backgroundColor: AppColors.blue600,
              foregroundColor: AppColors.white,
              minimumSize: const Size(0, 32),
              padding: const EdgeInsets.symmetric(horizontal: 12),
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
              ),
              textStyle: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
            ),
            child: Text(context.t('ok')),
          ),
        ],
      ),
    );
  }
}

/// The tip (once) and "5 sows" above the rows.
class ShortListTop extends StatelessWidget {
  const ShortListTop({super.key, required this.model, required this.count, this.boars = false});

  final ShortListModel model;
  final int count;

  /// "5 boars" instead of "5 sows".
  final bool boars;

  @override
  Widget build(BuildContext context) {
    if (count == 0) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (model.showTip) ShortListTip(onOk: model.dismissTip, boars: boars),
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Text(
            count == 1
                ? context.t(boars ? 'shortListCountBoarOne' : 'shortListCountOne')
                : context.t(boars ? 'shortListCountBoars' : 'shortListCount', {'n': count}),
            key: const Key('shortListCount'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ),
      ],
    );
  }
}

/// Her real card, opened from its row — untouched, with "▴ Hide" above it.
class OpenCard extends StatelessWidget {
  const OpenCard({
    super.key,
    required this.id,
    required this.onHide,
    required this.child,
  });

  final String id;
  final VoidCallback onHide;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      key: Key('shortOpen-$id'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Align(
          alignment: Alignment.centerRight,
          child: Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: InkWell(
              key: Key('shortHide-$id'),
              onTap: onHide,
              borderRadius: BorderRadius.circular(999),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 3,
                ),
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: AppColors.neutral200),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const LucideIcon(
                      Lucide.chevronUp,
                      size: 14,
                      color: AppColors.neutral500,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      context.t('hideCard'),
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        child,
      ],
    );
  }
}

/// [child] as it is — inside [OpenCard] (with "▴ Hide") when [open].
class OpenCardIf extends StatelessWidget {
  const OpenCardIf({
    super.key,
    required this.open,
    required this.id,
    required this.onHide,
    required this.child,
  });

  final bool open;
  final String id;
  final VoidCallback onHide;
  final Widget child;

  @override
  Widget build(BuildContext context) =>
      open ? OpenCard(id: id, onHide: onHide, child: child) : child;
}

/// The ▾ at the end of a row.
class RowChevron extends StatelessWidget {
  const RowChevron({super.key});

  @override
  Widget build(BuildContext context) => const LucideIcon(
    Lucide.chevronDown,
    size: 16,
    color: AppColors.neutral400,
  );
}
