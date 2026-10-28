import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';

/// A task's name for Heat Check / Health Assessment tasks: shown as plain
/// text ("Task name: Heat check - BELLA") with a small Change link — never an
/// empty box asking the farmer to type a name. Same as Web.
class AutoTaskName extends StatefulWidget {
  const AutoTaskName({
    super.key,
    required this.autoName,
    required this.controller,
    this.enabled = true,
  });

  /// The name used when nothing is typed, e.g. "Heat check - BELLA".
  final String autoName;
  final TextEditingController controller;
  final bool enabled;

  @override
  State<AutoTaskName> createState() => _AutoTaskNameState();
}

class _AutoTaskNameState extends State<AutoTaskName> {
  late bool _editing =
      widget.controller.text.trim().isNotEmpty &&
      widget.controller.text.trim() != widget.autoName;

  @override
  Widget build(BuildContext context) {
    if (_editing) {
      // Label above, text-sm box — same as Web.
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('heatTaskName'),
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 6),
          TextFormField(
            key: const Key('autoTaskNameInput'),
            controller: widget.controller,
            enabled: widget.enabled,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral900),
            decoration: InputDecoration(
              isDense: true,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 16,
                vertical: 12,
              ),
              hintText: widget.autoName,
              hintStyle: const TextStyle(
                fontSize: 14,
                color: AppColors.neutral400,
              ),
            ),
          ),
        ],
      );
    }
    return Row(
      key: const Key('autoTaskName'),
      children: [
        Expanded(
          child: Text(
            context.t('autoTaskName', {'name': widget.autoName}),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
          ),
        ),
        TextButton(
          key: const Key('autoTaskNameChange'),
          onPressed: widget.enabled
              ? () => setState(() {
                  if (widget.controller.text.trim().isEmpty) {
                    widget.controller.text = widget.autoName;
                  }
                  _editing = true;
                })
              : null,
          child: Text(context.t('changeLink')),
        ),
      ],
    );
  }
}
