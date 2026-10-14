import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api_exception.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/caretaker_controller.dart';

/// `POST /api/caretakers` — invites a caretaker by email. This never sends a
/// real email: it just creates a "pending" record the Owner UI then shows.
/// A 409 (duplicate email on this farm) is shown inline under the field
/// instead of as a snackbar.
Future<void> openInviteCaretakerSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('inviteCaretakerTitle'),
    child: const _InviteCaretakerForm(),
  );
}

class _InviteCaretakerForm extends StatefulWidget {
  const _InviteCaretakerForm();

  @override
  State<_InviteCaretakerForm> createState() => _InviteCaretakerFormState();
}

class _InviteCaretakerFormState extends State<_InviteCaretakerForm> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  bool _saving = false;
  String? _inlineError;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _inlineError = null);
    if (!_formKey.currentState!.validate()) return;

    final email = _email.text.trim();
    setState(() => _saving = true);
    try {
      await context.read<CaretakerController>().invite(email);
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('invitationSentMessage', {'email': email}));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      if (error is ApiException && error.statusCode == 409) {
        setState(() => _inlineError = error.message);
        _formKey.currentState!.validate();
      } else {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    // Early warnings while typing: a full email, not already on the team.
    final typed = _email.text.trim();
    final taken = context
        .watch<CaretakerController>()
        .caretakers
        .any((c) => c.email.trim().toLowerCase() == typed.toLowerCase());
    final badEmail = typed.isNotEmpty && !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(typed);
    return Form(
      key: _formKey,
      autovalidateMode: AutovalidateMode.onUserInteraction,
      onChanged: () => setState(() => _inlineError = null),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            context.t('caretakerEmailLabel'),
            style: Theme.of(context)
                .textTheme
                .bodyMedium
                ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
          ),
          const SizedBox(height: 6),
          TextFormField(
            controller: _email,
            enabled: !_saving,
            autofocus: true,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.done,
            onFieldSubmitted: (_) => _submit(),
            decoration: InputDecoration(
              hintText: context.t('caretakerEmailPlaceholder'),
            ),
            validator: (v) {
              if (_inlineError != null) return _inlineError;
              final value = (v ?? '').trim();
              if (value.isNotEmpty &&
                  context.read<CaretakerController>().caretakers.any((c) => c.email.trim().toLowerCase() == value.toLowerCase())) {
                return context.t('emailAlreadyInvited', {'email': value});
              }
              if (value.isEmpty) return context.t('emailRequired');
              if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value)) {
                return context.t('enterValidEmail');
              }
              return null;
            },
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: context.t('inviteCaretaker'),
            loading: _saving,
            onPressed: typed.isEmpty || badEmail || taken ? null : _submit,
          ),
        ],
      ),
    );
  }
}
