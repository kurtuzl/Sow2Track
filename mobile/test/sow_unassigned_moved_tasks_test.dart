// "Sow Unassigned" says when her open tasks moved with her.

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/models/notification.dart';

AppNotification _n(Map<String, dynamic> data) => AppNotification.fromJson({
      'id': 'n1',
      'type': 'sowUnassigned',
      'sowId': 's1',
      'breedingId': null,
      'taskId': null,
      'healthAssessmentId': null,
      'caretakerId': 'c1',
      'data': data,
      'read': false,
      'readAt': null,
      'createdAt': '2026-10-13T00:00:00.000Z',
    });

void main() {
  test('movedTasks comes from the server (0 when none moved)', () {
    expect(_n({'tagId': 'AUG 31', 'movedTasks': 2}).movedTasks, 2);
    expect(_n({'tagId': 'AUG 31'}).movedTasks, 0);
  });
}
