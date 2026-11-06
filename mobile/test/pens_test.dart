// A farm's pens — matched ignoring capitals and spaces, sorted with numbers
// counted, grouped with "No pen" last; a farrowing pen picked first when
// she's moved. Same as Web's pens.test.ts.

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/pens.dart';

void main() {
  test('the farm\'s pens: each once, A–Z with numbers counted', () {
    expect(farmPens(['Pen 10', 'Pen 2', 'pen 2', '', null]), ['Pen 2', 'Pen 10']);
  });

  test('typed like a farm pen: its spelling; "pen2" suggests Pen 2', () {
    expect(penToSave(' pen 2 ', ['Pen 2']), 'Pen 2');
    expect(penToSave('Pen 5', ['Pen 2']), 'Pen 5');
    expect(suggestPens('pen2', ['Pen 2', 'Pen 10', 'Boar pen']), ['Pen 2']);
  });

  test('filter and grouping; a farrowing pen first when moving', () {
    expect(inPen('pen 2', 'Pen 2'), isTrue);
    expect(inPen('', noPen), isTrue);
    expect(inPen('Pen 2', noPen), isFalse);
    final g = groupByPen(['Pen 10', '', 'Pen 2', 'pen 2'], (p) => p);
    expect([for (final x in g) (x.pen, x.items.length)], [('Pen 2', 2), ('Pen 10', 1), ('', 1)]);
    expect(farrowingPenOf(['Pen 1', 'Farrowing pen 1']), 'Farrowing pen 1');
    expect(farrowingPenOf(['Pen 1']), '');
  });
}
