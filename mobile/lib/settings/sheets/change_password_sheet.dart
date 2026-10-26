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

/// Extracted from the Account Settings sheet into its own top-level Settings
/// row — same Firebase reauthenticate-then-`updatePassword` logic, unchanged.
Future<void> openChangePasswordSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('changePassword'),
    child: const _ChangePasswordForm(),
  );
}

class _ChangePasswordForm extends StatefulWidget {
  const _ChangePasswordForm();

  @override
  State<_ChangePasswordForm> createState() => _ChangePasswordFormState();
}

class _ChangePasswordFormState extends State<_ChangePasswordForm> {
  final _currentPassword = TextEditingController();
  final _newPassword = TextEditingController();
  final _confirmPassword = TextEditingController();
  String? _passwordError;
  bool _changingPassword = false;

  @override
  void dispose() {
    _currentPassword.dispose();
    _newPassword.dispose();
    _confirmPassword.dispose();
    super.dispose();
  }

  Future<void> _changePassword() async {
    if (_currentPassword.text.isEmpty ||
        _newPassword.text.isEmpty ||
        _confirmPassword.text.isEmpty) {
      setState(() => _passwordError = context.tRead('allFieldsRequired'));
      return;
    }
    if (_newPassword.text.length < 8) {
      setState(() => _passwordError = context.tRead('atLeastEightCharacters'));
      return;
    }
    if (_newPassword.text != _confirmPassword.text) {
      setState(() => _passwordError = context.tRead('passwordsDoNotMatch'));
      return;
    }
    setState(() {
      _passwordError = null;
      _changingPassword = true;
    });
    try {
      await context.read<AuthController>().changePassword(
            currentPassword: _currentPassword.text,
            newPassword: _newPassword.text,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('passwordChangedSuccess'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _passwordError = isWrongCurrentPassword(error)
          ? context.tRead('currentPasswordWrong')
          : authErrorMessage(error, context.read<AuthController>().language));
    } finally {
      if (mounted) setState(() => _changingPassword = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PasswordField(
          controller: _currentPassword,
          label: context.t('currentPasswordLabel'),
          enabled: !_changingPassword,
        ),
        const SizedBox(height: 16),
        PasswordField(
          controller: _newPassword,
          label: context.t('newPasswordLabel'),
          enabled: !_changingPassword,
        ),
        const SizedBox(height: 16),
        PasswordField(
          controller: _confirmPassword,
          label: context.t('confirmNewPasswordLabel'),
          enabled: !_changingPassword,
        ),
        if (_passwordError != null) ...[
          const SizedBox(height: 12),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.red50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.red200),
            ),
            child: Text(
              _passwordError!,
              style: const TextStyle(color: AppColors.red600, fontSize: 13),
            ),
          ),
        ],
        const SizedBox(height: 24),
        PrimaryButton(
          label: context.t('changePassword'),
          loading: _changingPassword,
          onPressed: _changePassword,
        ),
      ],
    );
  }
}
