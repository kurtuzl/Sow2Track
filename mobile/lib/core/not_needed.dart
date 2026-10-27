import '../models/vaccination_record.dart';

// Plans "Not needed" — never done, and not needed any more (pregnancy lost,
// sow died, piglets sold…). Kept in her history, folded under each section
// ("3 plans not needed"). Same reasons as the server and Web
// (lib/notNeeded.ts).

const _statusKeys = {
  'pregnancy-lost': 'vaxNotNeededPregnancyLost',
  'sow-archived': 'vaxNotNeededSowArchived',
  'sow-died': 'vaxNotNeededSowDied',
  'piglets-sold': 'vaxNotNeededPigletsSold',
  'piglets-gone': 'vaxNotNeededPigletsGone',
  'piglets-died': 'vaxNotNeededPigletsDied',
  'no-piglets': 'vaxNotNeededNoPiglets',
  'foster-litter': 'vaxNotNeededFosterLitter',
};

const _tagKeys = {
  'pregnancy-lost': 'vaxTagPregnancyLost',
  'sow-archived': 'vaxTagSowArchived',
  'sow-died': 'vaxTagSowDied',
  'piglets-sold': 'vaxTagPigletsSold',
  'piglets-gone': 'vaxTagPigletsGone',
  'piglets-died': 'vaxTagPigletsDied',
  'no-piglets': 'vaxTagNoPiglets',
  'foster-litter': 'vaxTagFosterLitter',
};

/// On the card: "Not needed · sow died".
String notNeededStatusKey(String reason) =>
    _statusKeys[reason] ?? 'vaxNotNeededSowArchived';

/// The tag on the folded row: "Sow died".
String notNeededTagKey(String reason) =>
    _tagKeys[reason] ?? 'vaxTagSowArchived';

/// Her weaned piglets were marked sold (their plans left aren't needed).
bool pigletsSoldFor(String breedingId, List<VaccinationRecord> records) =>
    records.any(
      (r) =>
          r.breedingId == breedingId &&
          r.type == VaccinationRecord.typePiglet &&
          r.notNeededReason == 'piglets-sold',
    );
