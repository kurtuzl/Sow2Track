// Messages look like Web's toasts: a light tinted box at the top with an
// icon and ✕ — green done, red problem, blue info — gone after a few
// seconds, or closed with ✕. A new one replaces the one showing.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/app_colors.dart';
import 'package:mobile/shared/widgets/snack.dart';
import 'test_helpers/lucide_finder.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

void main() {
  Future<void> pump(WidgetTester tester, void Function(BuildContext) onTap) async {
    await tester.pumpWidget(MaterialApp(
      home: Builder(
        builder: (context) => Scaffold(
          appBar: AppBar(title: const Text('Page')),
          body: Center(child: TextButton(onPressed: () => onTap(context), child: const Text('go'))),
        ),
      ),
    ));
    await tester.tap(find.text('go'));
    await tester.pump(const Duration(milliseconds: 300));
  }

  Color? colorOf(WidgetTester tester, SnackTone tone) =>
      tester.widget<Material>(find.byKey(Key('appToast-${tone.name}'))).color;

  testWidgets('success: green, at the top under the app bar; gone after 4 s', (tester) async {
    await pump(tester, (c) => showSnack(c, 'Task created'));
    expect(find.text('Task created'), findsOneWidget);
    expect(colorOf(tester, SnackTone.success), AppColors.emerald50);
    expect(findLucide(Lucide.circleCheck), findsOneWidget);
    // Under the app bar, not at the bottom.
    expect(tester.getTopLeft(find.byKey(const Key('appToast-success'))).dy, lessThan(200));
    await tester.pump(const Duration(seconds: 5));
    expect(find.text('Task created'), findsNothing);
  });

  testWidgets('error: red, with ✕ to close it right away', (tester) async {
    await pump(tester, (c) => showSnack(c, 'This task is no longer available', isError: true));
    expect(colorOf(tester, SnackTone.error), AppColors.red50);
    await tester.tap(find.byKey(const Key('appToastClose')));
    await tester.pump();
    expect(find.text('This task is no longer available'), findsNothing);
  });

  testWidgets('info: blue; a new message replaces the one showing', (tester) async {
    await pump(tester, (c) {
      showSnack(c, 'First');
      showSnack(c, 'You can mark her as moved from Dec 16', tone: SnackTone.info);
    });
    expect(find.text('First'), findsNothing);
    expect(colorOf(tester, SnackTone.info), AppColors.blue50);
    await tester.pump(const Duration(seconds: 5));
  });
}
