/// One vaccination, medication, or health-practice entry — mirrors the Web
/// `VaccinationRecord` type (`web/src/lib/types.ts`) and the backend's
/// `/api/vaccination-records` serializer. [breedingId] is null only for a
/// `type: 'sow'` record that stands outside any gestation cycle; a
/// `type: 'piglet'` record always belongs to a litter's breeding.
class VaccinationRecord {
  const VaccinationRecord({
    required this.id,
    required this.sowId,
    required this.breedingId,
    required this.type,
    required this.name,
    required this.category,
    required this.notes,
    required this.timingKey,
    required this.scheduledDate,
    required this.completed,
    required this.completedDate,
    required this.completedBy,
    required this.completionNotes,
    required this.isAdHoc,
  });

  static const String typeSow = 'sow';
  static const String typePiglet = 'piglet';

  static const String categoryVaccine = 'vaccine';
  static const String categoryMedication = 'medication';
  static const String categoryPractice = 'practice';

  final String id;
  final String sowId;
  final String? breedingId;

  /// `sow` or `piglet`.
  final String type;
  final String name;

  /// `vaccine`, `medication`, or `practice`.
  final String category;
  final String notes;

  /// Timeline slot key (e.g. "2w-bf") when created from one.
  final String? timingKey;

  /// `yyyy-MM-dd`, or null.
  final String? scheduledDate;
  final bool completed;
  final String? completedDate;
  final String? completedBy;
  final String? completionNotes;
  final bool isAdHoc;

  factory VaccinationRecord.fromJson(Map<String, dynamic> json) =>
      VaccinationRecord(
        id: json['id'] as String? ?? '',
        sowId: json['sowId'] as String? ?? '',
        breedingId: json['breedingId'] as String?,
        type: json['type'] as String? ?? typeSow,
        name: json['name'] as String? ?? '',
        category: json['category'] as String? ?? categoryVaccine,
        notes: json['notes'] as String? ?? '',
        timingKey: json['timingKey'] as String?,
        scheduledDate: json['scheduledDate'] as String?,
        completed: json['completed'] as bool? ?? false,
        completedDate: json['completedDate'] as String?,
        completedBy: json['completedBy'] as String?,
        completionNotes: json['completionNotes'] as String?,
        isAdHoc: json['isAdHoc'] as bool? ?? false,
      );
}
