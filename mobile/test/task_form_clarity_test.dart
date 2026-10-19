// Task forms in plain words: Heat Check / Health Assessment tasks name
// themselves (plain text with Change), and "Who will do it?" appears only
// once a sow is picked.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/tasks/widgets/auto_task_name.dart';
import 'package:mobile/tasks/widgets/heat_check_task_fields.dart';

import 'test_helpers/fake_auth.dart';

Widget _wrap(Widget child) => ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(home: Scaffold(body: SingleChildScrollView(child: child))),
    );

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('AutoTaskName: plain text first; Change opens the box with the name filled in', (tester) async {
    final controller = TextEditingController();
    await tester.pumpWidget(_wrap(AutoTaskName(autoName: 'Heat check - BELLA', controller: controller)));
    await tester.pumpAndSettle();
    expect(find.text('Task name: Heat check - BELLA'), findsOneWidget);
    expect(find.byKey(const Key('autoTaskNameInput')), findsNothing);
    await tester.tap(find.byKey(const Key('autoTaskNameChange')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('autoTaskNameInput')), findsOneWidget);
    expect(controller.text, 'Heat check - BELLA');
  });

  testWidgets('Heat Check form: "Who will do it?" only once a sow is picked; "Me" for the Owner', (tester) async {
    final bella = Sow.fromJson({'id': 's1', 'tagId': 'BELLA', 'breed': 'L', 'status': 'Open', 'assignedTo': 'c1'});
    final juan = Caretaker.fromJson({'id': 'c1', 'email': 'j@farm.com', 'name': 'Juan', 'status': 'active', 'ownerId': 'o'});
    var selected = <String>[];
    await tester.pumpWidget(_wrap(StatefulBuilder(
      builder: (context, setState) => HeatCheckTaskFields(
        sows: [bella],
        caretakers: [juan],
        openTasks: const [],
        selectedIds: selected,
        onChanged: (ids) => setState(() => selected = ids),
        who: null,
        onWho: (_) {},
        windowHint: null,
        dayOf: (_) => 20,
      ),
    )));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('who-me')), findsNothing);
    await tester.tap(find.byKey(const Key('heatSow-s1')));
    await tester.pumpAndSettle();
    // Me (default) or any caretaker.
    expect(find.byKey(const Key('who-me')), findsOneWidget);
    expect(find.byKey(const Key('who-c1')), findsOneWidget);
    expect(find.text('Juan'), findsOneWidget);
  });
}
