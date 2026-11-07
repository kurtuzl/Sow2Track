// The care timeline's column words follow the app language (same as Web).

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/vaccination_timeline.dart';

void main() {
  tearDown(() => dateDisplayLanguage = 'en');

  test('English stays as it is', () {
    dateDisplayLanguage = 'en';
    final col = sowCols.firstWhere((c) => c.key == '4w-bf');
    expect(col.fullLabel, '4 weeks before');
  });

  test('Tagalog: "4 weeks bago", "Araw ng anak"', () {
    dateDisplayLanguage = 'tl';
    expect(
      sowCols.firstWhere((c) => c.key == '4w-bf').fullLabel,
      '4 weeks bago',
    );
    expect(
      sowCols.firstWhere((c) => c.key == 'farrowing').fullLabel,
      'Araw ng anak',
    );
    expect(timelineWords('after', 'tl'), 'pagkatapos');
  });
}
