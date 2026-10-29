import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/auth_error_messages.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/password_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';
import '../../services/user_api.dart';
import '../../core/api_exception.dart';
import '../../core/errors.dart';
import '../../shared/widgets/form_notes.dart';
import '../../shared/widgets/verify_email_banner.dart';

/// Figma Make `AccountSettingsModal`, scoped to Phase 1: Name (editable) +
/// Email (editable, via Firebase's verification-link flow). Change Password
/// is its own top-level Settings row/sheet (`change_password_sheet.dart`),
/// and Farm Name/Phone are excluded — Farm Management already owns the
/// former, and the latter isn't part of the current profile schema.
Future<void> openAccountSettingsSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('accountSettingsTitle'),
    child: const _AccountSettingsForm(),
  );
}

class _AccountSettingsForm extends StatefulWidget {
  const _AccountSettingsForm();

  @override
  State<_AccountSettingsForm> createState() => _AccountSettingsFormState();
}

class _AccountSettingsFormState extends State<_AccountSettingsForm> {
  // The Settings screen already refreshed the profile on open (see
  // settings_screen.dart), so `AuthController.user` is current here.
  late final String _originalEmail =
      context.read<AuthController>().user?.email ?? '';
  late final TextEditingController _name = TextEditingController(
    text: context.read<AuthController>().user?.displayName ?? '',
  );
  late final TextEditingController _email = TextEditingController(
    text: _originalEmail,
  );
  final _emailPassword = TextEditingController();
  bool _savingAccount = false;

  /// Save was pressed: what's missing shows in red.
  bool _tried = false;

  // Contact (optional): phone, and the Owner's recovery email.
  final _phone = TextEditingController();
  final _recovery = TextEditingController();
  String _savedPhone = '';
  String _savedRecovery = '';
  String? _recoveryError;
  String? _phoneError;
  late final bool _isOwner = !context.read<AuthController>().isCaretaker;

  @override
  void initState() {
    super.initState();
    // "Still needed" follows what's typed.
    _name.addListener(_rebuild);
    _emailPassword.addListener(_rebuild);
    context
        .read<UserApi>()
        .fetchPreferences()
        .then((p) {
          if (!mounted) return;
          setState(() {
            _savedPhone = p.phone ?? '';
            _savedRecovery = p.recoveryEmail ?? '';
            _phone.text = _savedPhone;
            _recovery.text = _savedRecovery;
          });
        })
        .catchError((_) {});
  }

  bool get _phoneChanged => _phone.text.trim() != _savedPhone;
  bool get _recoveryChanged =>
      _recovery.text.trim().toLowerCase() != _savedRecovery.toLowerCase();

  void _rebuild() {
    if (mounted) setState(() {});
  }

  bool get _emailChanged =>
      _email.text.trim().toLowerCase() != _originalEmail.toLowerCase();

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _emailPassword.dispose();
    _phone.dispose();
    _recovery.dispose();
    super.dispose();
  }

  Future<void> _saveAccount() async {
    final name = _name.text.trim();
    final emailChanged = _emailChanged;
    if (name.isEmpty || (emailChanged && _emailPassword.text.isEmpty)) {
      setState(() => _tried = true);
      goToFirstProblem(context);
      return;
    }

    setState(() => _savingAccount = true);
    final auth = context.read<AuthController>();
    final userApi = context.read<UserApi>();
    try {
      if (name != (auth.user?.displayName ?? '')) {
        await auth.updateDisplayName(name);
      }
      if (_phoneChanged || (_isOwner && _recoveryChanged)) {
        try {
          await userApi.updateContact(
            phone: _phoneChanged ? _phone.text.trim() : null,
            recoveryEmail: _isOwner && _recoveryChanged
                ? _recovery.text.trim()
                : null,
          );
        } catch (error) {
          // Someone else's login or number: say so on the field.
          final reason = error is ApiException ? error.reason : null;
          final recoveryKey = const {
            'RECOVERY_IS_CARETAKER': 'recoveryIsCaretaker',
            'RECOVERY_IS_ANOTHER_LOGIN': 'recoveryIsAnotherLogin',
          }[reason];
          if (recoveryKey != null || reason == 'PHONE_IN_USE') {
            if (mounted) {
              setState(() {
                if (recoveryKey != null) {
                  _recoveryError = context.tRead(recoveryKey);
                } else {
                  _phoneError = context.tRead('phoneInUse');
                }
              });
            }
            return;
          }
          if (mounted) showSnack(context, describeError(error), isError: true);
          return;
        }
      }
      if (emailChanged) {
        await auth.updateEmail(
          currentPassword: _emailPassword.text,
          newEmail: _email.text.trim(),
        );
        if (!mounted) return;
        Navigator.of(context).pop();
        showSnack(context, context.tRead('verificationLinkSentMessage'));
      } else {
        if (!mounted) return;
        Navigator.of(context).pop();
        showSnack(context, context.tRead('accountSettingsUpdated'));
      }
    } catch (error) {
      if (!mounted) return;
      showSnack(
        context,
        isWrongCurrentPassword(error)
            ? context.tRead('currentPasswordWrong')
            : authErrorMessage(error, context.read<AuthController>().language),
        isError: true,
      );
    } finally {
      if (mounted) setState(() => _savingAccount = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _Label(context.t('fullNameLabel')),
        const SizedBox(height: 6),
        ProblemSpot(
          on: _tried && _name.text.trim().isEmpty,
          child: TextField(
            controller: _name,
            enabled: !_savingAccount,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              hintText: 'Your name',
              errorText: _tried && _name.text.trim().isEmpty
                  ? context.t('nameRequired')
                  : null,
            ),
          ),
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            _Label(context.t('emailLabel')),
            const SizedBox(width: 8),
            const EmailVerifiedTag(),
          ],
        ),
        const SizedBox(height: 6),
        TextField(
          controller: _email,
          enabled: !_savingAccount,
          keyboardType: TextInputType.emailAddress,
          onChanged: (_) => setState(() {}),
          decoration: InputDecoration(
            helperText: _emailChanged
                ? context.t('verificationLinkHint')
                : null,
            helperMaxLines: 2,
          ),
        ),
        // Verified? (the top bar's buttons, always here)
        if (!_emailChanged) ...[
          const SizedBox(height: 10),
          const EmailVerificationStatus(),
        ],
        const SizedBox(height: 16),
        _Label(context.t('phoneOptionalLabel')),
        const SizedBox(height: 6),
        TextField(
          key: const Key('accountPhone'),
          controller: _phone,
          enabled: !_savingAccount,
          keyboardType: TextInputType.phone,
          onChanged: (_) {
            if (_phoneError != null) setState(() => _phoneError = null);
          },
          decoration: InputDecoration(
            hintText: '0917 123 4567',
            helperText: context.t(
              _isOwner ? 'phoneOwnerHint' : 'phoneCaretakerHint',
            ),
            helperMaxLines: 2,
            errorText: _phoneError,
            errorMaxLines: 2,
          ),
        ),
        if (_isOwner) ...[
          const SizedBox(height: 16),
          _Label(context.t('recoveryEmailLabel')),
          const SizedBox(height: 6),
          TextField(
            key: const Key('accountRecoveryEmail'),
            controller: _recovery,
            enabled: !_savingAccount,
            keyboardType: TextInputType.emailAddress,
            onChanged: (_) {
              if (_recoveryError != null) setState(() => _recoveryError = null);
            },
            decoration: InputDecoration(
              hintText: 'backup@example.com',
              helperText: context.t('recoveryEmailHint'),
              helperMaxLines: 2,
              errorText: _recoveryError,
              errorMaxLines: 2,
            ),
          ),
        ],
        if (_emailChanged) ...[
          const SizedBox(height: 16),
          ProblemSpot(
            on: _tried && _emailPassword.text.isEmpty,
            child: PasswordField(
              controller: _emailPassword,
              label: context.t('currentPasswordLabel'),
              enabled: !_savingAccount,
            ),
          ),
          FieldError(
            _tried && _emailPassword.text.isEmpty
                ? context.t('enterPasswordForEmailChange')
                : null,
          ),
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              context.t('requiredToConfirmEmailChange'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ),
        ],
        const SizedBox(height: 24),
        StillNeeded(
          tried: _tried,
          items: [
            if (_name.text.trim().isEmpty) context.t('fullNameLabel'),
            if (_emailChanged && _emailPassword.text.isEmpty)
              context.t('currentPasswordLabel'),
          ],
        ),
        PrimaryButton(
          label: context.t('saveChanges'),
          loading: _savingAccount,
          onPressed: _saveAccount,
        ),
      ],
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Align(
    alignment: Alignment.centerLeft,
    child: Text(
      text,
      style: Theme.of(context).textTheme.bodyMedium
          ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
    ),
  );
}
