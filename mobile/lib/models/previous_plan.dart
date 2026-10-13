/// One plan from a sow's last farrowed cycle, offered again on her new
/// pregnancy ("Use last cycle's plan") — `GET /api/vaccination-records/
/// previous-plans`, same shape as Web's `PreviousPlanItem`. [scheduledDate]
/// is already moved to this cycle; null = dated when she farrows.
class PreviousPlanItem {
  const PreviousPlanItem({
    required this.type,
    required this.name,
    required this.category,
    required this.notes,
    required this.timingKey,
    required this.scheduledDate,
  });

  factory PreviousPlanItem.fromJson(Map<String, dynamic> json) => PreviousPlanItem(
        type: json['type'] as String? ?? 'sow',
        name: json['name'] as String? ?? '',
        category: json['category'] as String? ?? 'vaccine',
        notes: json['notes'] as String? ?? '',
        timingKey: json['timingKey'] as String? ?? '',
        scheduledDate: json['scheduledDate'] as String?,
      );

  final String type;
  final String name;
  final String category;
  final String notes;
  final String timingKey;
  final String? scheduledDate;

  /// Same identity the server matches on.
  String get key => '$type|$timingKey|${name.trim().toLowerCase()}';

  Map<String, dynamic> toPickJson() => {'type': type, 'timingKey': timingKey, 'name': name};
}

class PreviousPlan {
  const PreviousPlan({
    required this.breedingId,
    required this.sowId,
    required this.previousFarrowingDate,
    required this.items,
  });

  factory PreviousPlan.fromJson(Map<String, dynamic> json) => PreviousPlan(
        breedingId: json['breedingId'] as String? ?? '',
        sowId: json['sowId'] as String? ?? '',
        previousFarrowingDate: json['previousFarrowingDate'] as String? ?? '',
        items: (json['items'] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>()
            .map(PreviousPlanItem.fromJson)
            .toList(),
      );

  final String breedingId;
  final String sowId;
  final String previousFarrowingDate;
  final List<PreviousPlanItem> items;
}
