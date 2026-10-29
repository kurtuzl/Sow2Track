import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../services/user_api.dart';
import '../../settings/sheets/account_settings_sheet.dart';
import '../../shared/widgets/lucide_icons.dart';

const _laterKey = 'recoveryReminderLaterAt';
const _laterDays = 30;

/// An Owner with no phone and no recovery email: if they ever lose their
/// email, the Sow2Track team has no way to confirm it's them. A gentle
/// reminder (still optional) — "Later" hides it for 30 days. Same as Web.
class RecoveryReminder extends StatefulWidget {
  const RecoveryReminder({super.key});

  @override
  State<RecoveryReminder> createState() => _RecoveryReminderState();
}

class _RecoveryReminderState extends State<RecoveryReminder> {
  bool _show = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _check());
  }

  Future<void> _check() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final at = prefs.getInt(_laterKey) ?? 0;
      final laterOn =
          at > 0 &&
          DateTime.now().millisecondsSinceEpoch - at <
              _laterDays * 24 * 60 * 60 * 1000;
      if (laterOn) return;
      if (!mounted) return;
      final me = await context.read<UserApi>().fetchPreferences();
      final none = (me.phone ?? '').isEmpty && (me.recoveryEmail ?? '').isEmpty;
      if (mounted) setState(() => _show = none);
    } catch (_) {
      // No reminder when it can't be checked.
    }
  }

  Future<void> _later() async {
    setState(() => _show = false);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setInt(_laterKey, DateTime.now().millisecondsSinceEpoch);
    } catch (_) {
      // Can't remember "Later" — it just shows again next time.
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_show) return const SizedBox.shrink();
    return Container(
      key: const Key('recoveryReminder'),
      margin: const EdgeInsets.fromLTRB(24, 16, 24, 0),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.amber50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const LucideIcon(
                Lucide.shieldCheck,
                size: 18,
                color: AppColors.amber700,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  context.t('recoveryReminderTitle'),
                  style: const TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.amber900,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            context.t('recoveryReminderBody'),
            style: const TextStyle(
              fontSize: 12.5,
              height: 1.4,
              color: AppColors.amber800,
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: ElevatedButton(
                  key: const Key('recoveryReminderAdd'),
                  onPressed: () async {
                    await openAccountSettingsSheet(context);
                    if (mounted) await _check();
                  },
                  child: Text(context.t('recoveryReminderAdd')),
                ),
              ),
              const SizedBox(width: 8),
              TextButton(
                key: const Key('recoveryReminderLater'),
                onPressed: _later,
                child: Text(
                  context.t('recoveryReminderLater'),
                  style: const TextStyle(
                    color: AppColors.amber800,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
