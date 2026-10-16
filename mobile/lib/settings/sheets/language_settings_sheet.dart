import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';

/// Figma Make `LanguageSettingsModal` — Phase 3a: routes through the shared
/// [AuthController] (immediate app-wide effect + Firestore persistence via
/// the unchanged Phase 2 contract) instead of its own local fetch/save.
Future<void> openLanguageSettingsSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('languageSettings'),
    child: const _LanguageSettingsForm(),
  );
}

class _Lang {
  const _Lang(this.code, this.name, this.nativeName);
  final String code;
  final String name;
  final String nativeName;
}

const _languages = [
  _Lang('en', 'English', 'English'),
  _Lang('tl', 'Tagalog', 'Tagalog'),
];

class _LanguageSettingsForm extends StatefulWidget {
  const _LanguageSettingsForm();

  @override
  State<_LanguageSettingsForm> createState() => _LanguageSettingsFormState();
}

class _LanguageSettingsFormState extends State<_LanguageSettingsForm> {
  String? _saving;

  Future<void> _selectLanguage(String code) async {
    final auth = context.read<AuthController>();
    if (code == auth.language) {
      Navigator.of(context).pop();
      return;
    }
    setState(() => _saving = code);
    try {
      await auth.setLanguage(code);
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(
        context,
        code == 'en'
            ? context.tRead('languageChangedToEnglish')
            : context.tRead('languageChangedToTagalog'),
      );
    } catch (error) {
      if (!mounted) return;
      showSnack(context, context.tRead('couldNotChangeLanguage'), isError: true);
    } finally {
      if (mounted) setState(() => _saving = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final language = context.watch<AuthController>().language;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('selectLanguage'),
          style: const TextStyle(color: AppColors.neutral600, fontSize: 14),
        ),
        const SizedBox(height: 16),
        for (final lang in _languages) ...[
          _LanguageOption(
            name: lang.name,
            nativeName: lang.nativeName,
            selected: language == lang.code,
            enabled: _saving == null,
            onTap: () => _selectLanguage(lang.code),
          ),
          if (lang != _languages.last) const SizedBox(height: 12),
        ],
      ],
    );
  }
}

class _LanguageOption extends StatelessWidget {
  const _LanguageOption({
    required this.name,
    required this.nativeName,
    required this.selected,
    required this.enabled,
    required this.onTap,
  });

  final String name;
  final String nativeName;
  final bool selected;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: enabled ? onTap : null,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected ? AppColors.emerald600 : AppColors.neutral200,
            width: 2,
          ),
          color: selected ? AppColors.emerald50 : null,
        ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    name,
                    style: const TextStyle(
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral900,
                    ),
                  ),
                  Text(
                    nativeName,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.neutral600,
                    ),
                  ),
                ],
              ),
            ),
            if (selected)
              const LucideIcon(Lucide.check, size: 20, color: AppColors.emerald600),
          ],
        ),
      ),
    );
  }
}
