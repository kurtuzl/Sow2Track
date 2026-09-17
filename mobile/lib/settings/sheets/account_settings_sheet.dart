import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/auth_error_messages.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/password_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';

/// Figma Make `AccountSettingsModal`, scoped to Phase 1: Name (editable) +
/// Email (editable, via Firebase's verification-link flow). Change Password
/// is its own top-level Settings row/sheet (`change_password_sheet.dart`),
/// and Farm Name/Phone are excluded — Farm Management already owns the
/// former, and the latter isn't part of the current profile schema.
Future<void> openAccountSettingsSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: 'Account Settings',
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
  late final TextEditingController _email =
      TextEditingController(text: _originalEmail);
  final _emailPassword = TextEditingController();
  bool _savingAccount = false;

  bool get _emailChanged =>
      _email.text.trim().toLowerCase() != _originalEmail.toLowerCase();

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _emailPassword.dispose();
    super.dispose();
  }

  Future<void> _saveAccount() async {
    final name = _name.text.trim();
    if (name.isEmpty) {
      showSnack(context, 'Name is required.', isError: true);
      return;
    }
    final emailChanged = _emailChanged;
    if (emailChanged && _emailPassword.text.isEmpty) {
      showSnack(context, 'Enter your current password to change your email.',
          isError: true);
      return;
    }

    setState(() => _savingAccount = true);
    final auth = context.read<AuthController>();
    try {
      if (name != (auth.user?.displayName ?? '')) {
        await auth.updateDisplayName(name);
      }
      if (emailChanged) {
        await auth.updateEmail(
          currentPassword: _emailPassword.text,
          newEmail: _email.text.trim(),
        );
        if (!mounted) return;
        Navigator.of(context).pop();
        showSnack(
          context,
          'A verification link was sent to your new email. Your email '
          'address will update after you verify it.',
        );
      } else {
        if (!mounted) return;
        Navigator.of(context).pop();
        showSnack(context, 'Account settings updated');
      }
    } catch (error) {
      if (!mounted) return;
      showSnack(context, authErrorMessage(error), isError: true);
    } finally {
      if (mounted) setState(() => _savingAccount = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const _Label('Full Name'),
        const SizedBox(height: 6),
        TextField(
          controller: _name,
          enabled: !_savingAccount,
          decoration: const InputDecoration(hintText: 'Your name'),
        ),
        const SizedBox(height: 16),
        const _Label('Email'),
        const SizedBox(height: 6),
        TextField(
          controller: _email,
          enabled: !_savingAccount,
          keyboardType: TextInputType.emailAddress,
          onChanged: (_) => setState(() {}),
          decoration: InputDecoration(
            helperText: _emailChanged
                ? 'A verification link will be sent to this address — it '
                    'only takes effect once you confirm it.'
                : null,
            helperMaxLines: 2,
          ),
        ),
        if (_emailChanged) ...[
          const SizedBox(height: 16),
          PasswordField(
            controller: _emailPassword,
            label: 'Current Password',
            enabled: !_savingAccount,
          ),
          const Padding(
            padding: EdgeInsets.only(top: 4),
            child: Text(
              'Required to confirm your email change.',
              style: TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ),
        ],
        const SizedBox(height: 24),
        PrimaryButton(
          label: 'Save Changes',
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
          style: Theme.of(context)
              .textTheme
              .bodyMedium
              ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
        ),
      );
}
