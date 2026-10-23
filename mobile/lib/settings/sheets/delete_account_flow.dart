import 'package:flutter/material.dart';
import '../../core/motion.dart';
import 'package:provider/provider.dart';

import '../../core/api_exception.dart';
import '../../core/app_colors.dart';
import '../../core/auth_error_messages.dart';
import '../../core/confirmation_code.dart';
import '../../i18n/t.dart';
import '../../services/user_api.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';

/// Settings → Delete account: first what will be lost (real counts) with
/// Cancel / Proceed, then the typed code + password. Same flow as Web's
/// `DeleteAccountModal`.
Future<void> openDeleteAccountFlow(BuildContext context) async {
  final proceed = await showDialog<bool>(
    context: context,
    animationStyle: dialogAnimation,
    builder: (_) => const _DeleteAccountWarning(),
  );
  if (proceed != true || !context.mounted) return;
  await showDialog<void>(
    context: context,
    animationStyle: dialogAnimation,
    barrierDismissible: false,
    builder: (_) => const _DeleteAccountCode(),
  );
}

class _DeleteAccountWarning extends StatefulWidget {
  const _DeleteAccountWarning();

  @override
  State<_DeleteAccountWarning> createState() => _DeleteAccountWarningState();
}

class _DeleteAccountWarningState extends State<_DeleteAccountWarning> {
  Map<String, dynamic>? _preview;
  bool _loadError = false;

  @override
  void initState() {
    super.initState();
    context.read<UserApi>().fetchDeletePreview().then((p) {
      if (mounted) setState(() => _preview = p);
    }).catchError((Object _) {
      if (mounted) setState(() => _loadError = true);
    });
  }

  int _n(Map<String, dynamic> farm, String key) =>
      (farm[key] as num?)?.toInt() ?? 0;

  @override
  Widget build(BuildContext context) {
    final preview = _preview;
    final email = context.read<AuthController>().profile?.email ?? '';
    final farms = ((preview?['farms'] as List?) ?? const [])
        .cast<Map<String, dynamic>>();
    final owner = preview?['role'] == 'Owner';
    final caretakers =
        owner ? farms.fold<int>(0, (sum, f) => sum + _n(f, 'caretakers')) : 0;

    final String? intro;
    final lines = <String>[];
    String? extra;
    if (preview != null && owner) {
      intro = context.t('daOwnerIntro');
      for (final f in farms) {
        lines.add(context.t('daFarmLine', {
          'farm': f['name'] ?? '',
          'sows': _n(f, 'sows'),
          'boars': _n(f, 'boars'),
          'breedings': _n(f, 'breedings'),
          'checks': _n(f, 'healthChecks'),
          'tasks': _n(f, 'tasks'),
        }));
      }
      lines.add(context.t('daOwnerLogin', {'email': email}));
      if (caretakers > 0) {
        extra = context.t('daOwnerCaretakers', {'n': caretakers});
      }
    } else if (preview != null) {
      intro = context.t('daCaretakerIntro');
      for (final f in farms) {
        final tasks = _n(f, 'openTasks');
        final farrowings = _n(f, 'farrowings');
        var line = context.t('daCaretakerLeave', {'farm': f['farmName'] ?? ''});
        if (tasks + farrowings > 0) {
          line += ' ${context.t('daCaretakerWork', {
                'tasks': tasks,
                'farrowings': farrowings,
              })}';
        }
        lines.add(line);
      }
      lines.add(context.t('daCaretakerKeep'));
      lines.add(context.t('daCaretakerLogin', {'email': email}));
    } else {
      intro = null;
    }

    return Dialog(
      key: const Key('deleteAccountWarning'),
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(24, 24, 24, 8),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const _RedBadge(),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              context.t('daTitle'),
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w600,
                                color: AppColors.neutral900,
                              ),
                            ),
                            const SizedBox(height: 6),
                            if (preview == null && !_loadError)
                              Text(
                                context.t('daLoading'),
                                style: const TextStyle(
                                  fontSize: 14,
                                  color: AppColors.neutral600,
                                ),
                              ),
                            if (_loadError)
                              Text(
                                context.t('daLoadFailed'),
                                style: const TextStyle(
                                  fontSize: 14,
                                  color: AppColors.red600,
                                ),
                              ),
                            if (intro != null)
                              Text(
                                intro,
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.neutral900,
                                ),
                              ),
                            for (final line in lines)
                              Padding(
                                padding: const EdgeInsets.only(top: 4),
                                child: Text(
                                  '•  $line',
                                  style: const TextStyle(
                                    fontSize: 14,
                                    color: AppColors.neutral700,
                                  ),
                                ),
                              ),
                            if (extra != null) ...[
                              const SizedBox(height: 8),
                              Text(
                                extra,
                                style: const TextStyle(
                                  fontSize: 14,
                                  color: AppColors.neutral700,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  _AmberNote(context.t('daCannotUndo')),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.pop(context, false),
                    child: Text(context.t('cancel')),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    key: const Key('deleteAccountProceed'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.red600,
                    ),
                    onPressed: preview == null
                        ? null
                        : () => Navigator.pop(context, true),
                    child: Text(context.t('daProceed')),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _DeleteAccountCode extends StatefulWidget {
  const _DeleteAccountCode();

  @override
  State<_DeleteAccountCode> createState() => _DeleteAccountCodeState();
}

class _DeleteAccountCodeState extends State<_DeleteAccountCode> {
  late final String _code = generateConfirmationCode();
  final _codeController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _codeController.addListener(() => setState(() {}));
    _passwordController.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _codeController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  bool get _ready =>
      !_busy &&
      _codeController.text.trim().toUpperCase() == _code &&
      _passwordController.text.isNotEmpty;

  Future<void> _delete() async {
    // Taken now: after the delete this phone signs out and this dialog's
    // screen is gone.
    final overlay = Overlay.of(context, rootOverlay: true);
    final done = context.tRead('daDone');
    final navigator = Navigator.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context
          .read<AuthController>()
          .deleteAccount(_passwordController.text);
      if (navigator.mounted && navigator.canPop()) navigator.pop();
      showSnackIn(overlay, done);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = isWrongCurrentPassword(e)
            ? context.tRead('currentPasswordWrong')
            : (e is ApiException && e.statusCode == 401)
                ? context.tRead('daAgain')
                : context.tRead('daFailed');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      key: const Key('deleteAccountCode'),
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(24, 24, 24, 8),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const _RedBadge(),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              context.t('daCodeTitle'),
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w600,
                                color: AppColors.neutral900,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              context.t('daCodeHint'),
                              style: const TextStyle(
                                fontSize: 13,
                                height: 1.4,
                                color: AppColors.neutral500,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: AppColors.neutral50,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('deleteTypeCodePrompt'),
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral700,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          decoration: BoxDecoration(
                            color: AppColors.white,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: AppColors.neutral300),
                          ),
                          child: Text(
                            _code,
                            key: const Key('deleteAccountCodeText'),
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 6,
                              color: AppColors.neutral900,
                            ),
                          ),
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          key: const Key('deleteAccountCodeInput'),
                          controller: _codeController,
                          enabled: !_busy,
                          textAlign: TextAlign.center,
                          textCapitalization: TextCapitalization.characters,
                          autocorrect: false,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 3,
                          ),
                          decoration: InputDecoration(
                            hintText: context.t('enterCodePlaceholder'),
                          ),
                        ),
                        const SizedBox(height: 14),
                        Text(
                          context.t('daPasswordLabel'),
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral700,
                          ),
                        ),
                        const SizedBox(height: 8),
                        TextField(
                          key: const Key('deleteAccountPassword'),
                          controller: _passwordController,
                          enabled: !_busy,
                          obscureText: true,
                          autocorrect: false,
                          enableSuggestions: false,
                        ),
                      ],
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      _error!,
                      key: const Key('deleteAccountError'),
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                        color: AppColors.red600,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          Container(
            padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
            decoration: const BoxDecoration(
              border: Border(top: BorderSide(color: AppColors.neutral100)),
            ),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: _busy ? null : () => Navigator.pop(context),
                    child: Text(context.t('cancel')),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    key: const Key('deleteAccountConfirm'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.red600,
                    ),
                    onPressed: _ready ? _delete : null,
                    child: _busy
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: AppColors.white,
                            ),
                          )
                        : Text(context.t('daCodeTitle')),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _RedBadge extends StatelessWidget {
  const _RedBadge();

  @override
  Widget build(BuildContext context) => Container(
        width: 40,
        height: 40,
        alignment: Alignment.center,
        decoration: const BoxDecoration(
          color: AppColors.red100,
          shape: BoxShape.circle,
        ),
        child: const LucideIcon(Lucide.userX, size: 20, color: AppColors.red600),
      );
}

class _AmberNote extends StatelessWidget {
  const _AmberNote(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: AppColors.amber50,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.amber200),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const LucideIcon(
              Lucide.triangleAlert,
              size: 16,
              color: AppColors.amber700,
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                text,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                  color: AppColors.amber700,
                ),
              ),
            ),
          ],
        ),
      );
}
