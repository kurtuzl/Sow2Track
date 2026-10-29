import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/errors.dart';
import '../i18n/t.dart';
import '../services/user_api.dart';
import '../shared/widgets/lucide_icons.dart';

final _emailRe = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

/// "Request help from the team": an Owner who can't get in sends their name,
/// farm, the email they used and an email they can open now. It lands in the
/// team's Admin page (Requests). Never a password. Same as Web.
class HelpRequestForm extends StatefulWidget {
  const HelpRequestForm({super.key, required this.onBack});

  final VoidCallback onBack;

  @override
  State<HelpRequestForm> createState() => _HelpRequestFormState();
}

class _HelpRequestFormState extends State<HelpRequestForm> {
  final _name = TextEditingController();
  final _farm = TextEditingController();
  final _old = TextEditingController();
  final _contact = TextEditingController();
  final _what = TextEditingController();
  bool _tried = false;
  bool _sending = false;
  String? _sentTo;
  String? _error;

  @override
  void dispose() {
    for (final c in [_name, _farm, _old, _contact, _what]) {
      c.dispose();
    }
    super.dispose();
  }

  String? get _nameProblem =>
      _name.text.trim().length < 2 ? context.tRead('helpReqNeedName') : null;
  String? get _contactProblem => _emailRe.hasMatch(_contact.text.trim())
      ? null
      : context.tRead('helpReqNeedEmail');
  String? get _oldProblem =>
      _old.text.trim().isNotEmpty && !_emailRe.hasMatch(_old.text.trim())
      ? context.tRead('helpReqBadOldEmail')
      : null;

  Future<void> _send() async {
    setState(() => _tried = true);
    if (_nameProblem != null ||
        _contactProblem != null ||
        _oldProblem != null) {
      return;
    }
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      await context.read<UserApi>().sendHelpRequest(
        name: _name.text.trim(),
        farmName: _farm.text.trim(),
        oldEmail: _old.text.trim(),
        contactEmail: _contact.text.trim(),
        message: _what.text.trim(),
      );
      if (mounted) setState(() => _sentTo = _contact.text.trim());
    } catch (error) {
      if (mounted) setState(() => _error = describeError(error));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Widget _field(
    String labelKey,
    TextEditingController controller, {
    Key? key,
    String? hint,
    String? problem,
    TextInputType? type,
    int lines = 1,
    String? placeholder,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t(labelKey),
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 4),
          TextField(
            key: key,
            controller: controller,
            keyboardType: type,
            minLines: lines,
            maxLines: lines,
            onChanged: (_) {
              if (_tried) setState(() {});
            },
            style: const TextStyle(fontSize: 13.5),
            decoration: InputDecoration(
              isDense: true,
              hintText: placeholder,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 12,
                vertical: 11,
              ),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
                borderSide: const BorderSide(color: AppColors.neutral300),
              ),
            ),
          ),
          if (hint != null)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(
                hint,
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.neutral500,
                ),
              ),
            ),
          if (_tried && problem != null)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(
                problem,
                style: const TextStyle(fontSize: 11.5, color: AppColors.red600),
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final sentTo = _sentTo;
    if (sentTo != null) {
      return Column(
        key: const Key('helpRequestSent'),
        children: [
          const SizedBox(height: 6),
          Container(
            width: 48,
            height: 48,
            alignment: Alignment.center,
            decoration: const BoxDecoration(
              color: AppColors.emerald100,
              shape: BoxShape.circle,
            ),
            child: const LucideIcon(
              Lucide.circleCheck,
              size: 24,
              color: AppColors.emerald700,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            context.t('helpReqSentTitle'),
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            context.t('helpReqSentBody', {'email': sentTo}),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 13, color: AppColors.neutral600),
          ),
          const SizedBox(height: 12),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.amber50,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Text(
              context.t('helpReqNotUs'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 11.5, color: AppColors.amber800),
            ),
          ),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: widget.onBack,
              child: Text(context.t('helpReqBack')),
            ),
          ),
        ],
      );
    }

    return Column(
      key: const Key('helpRequestForm'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _field(
          'helpReqName',
          _name,
          key: const Key('helpReqName'),
          problem: _nameProblem,
        ),
        _field('helpReqFarm', _farm, key: const Key('helpReqFarm')),
        _field(
          'helpReqOldEmail',
          _old,
          key: const Key('helpReqOld'),
          type: TextInputType.emailAddress,
          problem: _oldProblem,
        ),
        _field(
          'helpReqContactEmail',
          _contact,
          key: const Key('helpReqContact'),
          type: TextInputType.emailAddress,
          hint: context.t('helpReqContactHint'),
          problem: _contactProblem,
        ),
        _field(
          'helpReqWhat',
          _what,
          key: const Key('helpReqWhat'),
          lines: 2,
          placeholder: context.t('helpReqWhatPlaceholder'),
        ),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            color: AppColors.neutral50,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Text(
            context.t('helpReqHow'),
            style: const TextStyle(
              fontSize: 11.5,
              height: 1.45,
              color: AppColors.neutral600,
            ),
          ),
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              _error!,
              style: const TextStyle(fontSize: 12, color: AppColors.red600),
            ),
          ),
        const SizedBox(height: 12),
        ElevatedButton.icon(
          key: const Key('helpReqSend'),
          onPressed: _sending ? null : _send,
          icon: const LucideIcon(Lucide.mail, size: 16),
          label: Text(context.t('helpReqSend')),
        ),
      ],
    );
  }
}
