import 'package:flutter/material.dart';

import '../../core/app_colors.dart';

/// Lightweight feedback toast — the Flutter equivalent of the prototype's
/// `sonner` toasts.
void showSnack(BuildContext context, String message, {bool isError = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(message),
        behavior: SnackBarBehavior.floating,
        backgroundColor:
            isError ? AppColors.red600 : AppColors.neutral900,
      ),
    );
}
