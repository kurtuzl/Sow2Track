import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/snack.dart';
import '../../services/user_api.dart';

/// Figma Make `LanguageSettingsModal` — Phase 2: the picker persists to
/// Firestore (via `UserApi.updateMe`) instead of the prototype's
/// localStorage, but selecting a language does NOT yet translate the rest of
/// the app (that's Phase 3's app-wide i18n system). The sheet's own title/
/// subtitle still switch language live, exactly like the prototype.
Future<void> openLanguageSettingsSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: 'Language Settings',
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
  String _language = 'en';
  bool _loading = true;
  String? _saving;

  @override
  void initState() {
    super.initState();
    context.read<UserApi>().fetchPreferences().then((prefs) {
      if (!mounted) return;
      setState(() {
        _language = prefs.language;
        _loading = false;
      });
    }).catchError((_) {
      if (!mounted) return;
      setState(() => _loading = false);
    });
  }

  Future<void> _selectLanguage(String code) async {
    if (code == _language) {
      Navigator.of(context).pop();
      return;
    }
    setState(() => _saving = code);
    try {
      await context.read<UserApi>().updateMe(language: code);
      if (!mounted) return;
      setState(() => _language = code);
      Navigator.of(context).pop();
      showSnack(
        context,
        code == 'en' ? 'Language changed to English' : 'Nabago ang wika sa Tagalog',
      );
    } catch (error) {
      if (!mounted) return;
      showSnack(context, 'Could not change your language.', isError: true);
    } finally {
      if (mounted) setState(() => _saving = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          _language == 'en'
              ? 'Select your preferred language'
              : 'Piliin ang iyong gustong wika',
          style: const TextStyle(color: AppColors.neutral600, fontSize: 14),
        ),
        const SizedBox(height: 16),
        for (final lang in _languages) ...[
          _LanguageOption(
            name: lang.name,
            nativeName: lang.nativeName,
            selected: _language == lang.code,
            enabled: !_loading && _saving == null,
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
              const Icon(Icons.check, size: 20, color: AppColors.emerald600),
          ],
        ),
      ),
    );
  }
}
