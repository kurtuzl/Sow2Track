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
    this.notNeededReason,
    this.task,
    this.createdByUid,
    this.completedByUid,
    this.createdByCaretakerName,
  });

  /// The caretaker task the Owner made for this plan, if any.
  final VaccinationRecordTask? task;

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

  /// Never done, and not needed any more — why ('sow-died', 'piglets-sold'…;
  /// same as the server). Kept in her history, folded "N plans not needed".
  final String? notNeededReason;

  /// Never done, and not needed any more.
  bool get isNotNeeded => !completed && notNeededReason != null;

  /// Who added it / who marked it done (null = unknown, before 2026-10-11).
  final String? createdByUid;
  final String? completedByUid;

  /// Set when a caretaker added it — "Added by Kurtaker".
  final String? createdByCaretakerName;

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
        notNeededReason: json['notNeededReason'] as String?,
        createdByUid: json['createdByUid'] as String?,
        completedByUid: json['completedByUid'] as String?,
        createdByCaretakerName: json['createdByCaretakerName'] as String?,
        task: json['task'] is Map<String, dynamic>
            ? VaccinationRecordTask.fromJson(
                json['task'] as Map<String, dynamic>,
              )
            : null,
      );
}

/// A plan's caretaker task, as shown on the plan ("Assigned to …").
class VaccinationRecordTask {
  const VaccinationRecordTask({
    required this.id,
    required this.assignedTo,
    required this.assigneeName,
    required this.completed,
    required this.dueDate,
  });

  final String id;
  final String? assignedTo;
  final String? assigneeName;
  final bool completed;
  final String? dueDate;

  factory VaccinationRecordTask.fromJson(Map<String, dynamic> json) =>
      VaccinationRecordTask(
        id: json['id'] as String? ?? '',
        assignedTo: json['assignedTo'] as String?,
        assigneeName: json['assigneeName'] as String?,
        completed: json['completed'] as bool? ?? false,
        dueDate: json['dueDate'] as String?,
      );
}
