import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/sow_order.dart';

void main() {
  test('A–Z, numbers counted, capitals ignored — same as Web', () {
    final tags = ['TEST-CHECK-LATE', '10', 'lisa', '2', 'FINAL SOW', '106', 'Jennie', '105', 'Sow 10', 'Sow 9'];
    expect(tags..sort(compareTags), [
      '2', '10', '105', '106', 'FINAL SOW', 'Jennie', 'lisa', 'Sow 9', 'Sow 10', 'TEST-CHECK-LATE',
    ]);
  });
}
