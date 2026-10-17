/// Mirrors the boar shape returned by the backend (`boarController.serializeBoar`)
/// for `GET/POST/PATCH/DELETE /api/boars`. A breeding links to a boar through
/// `Breeding.boarId` (the boar's document id).
class Boar {
  const Boar({
    required this.id,
    required this.boarNumber,
    required this.breed,
    this.idType,
    this.looks = '',
    this.pen = '',
    required this.weight,
    required this.notes,
    required this.archived,
    required this.ownerId,
    this.farmId = '',
    this.registrationDate,
    this.archivedAt,
    this.createdAt,
  });

  final String id;
  final String boarNumber;

  /// How he's identified; null = not set yet.
  final String? idType;
  final String looks;

  /// Where he is now.
  final String pen;
  final String breed;
  final String weight;
  final String notes;
  final bool archived;
  final String ownerId;

  /// The farm this record belongs to (Multiple Farms).
  final String farmId;

  /// yyyy-MM-dd. Defaults to today at registration; editable.
  final String? registrationDate;
  final DateTime? archivedAt;
  final DateTime? createdAt;

  factory Boar.fromJson(Map<String, dynamic> json) => Boar(
        id: json['id'] as String? ?? '',
        boarNumber: json['boarNumber'] as String? ?? '',
        idType: json['idType'] as String?,
        looks: json['looks'] as String? ?? '',
        pen: json['pen'] as String? ?? '',
        breed: json['breed'] as String? ?? '',
        weight: json['weight'] as String? ?? '',
        notes: json['notes'] as String? ?? '',
        archived: json['archived'] as bool? ?? false,
        ownerId: json['ownerId'] as String? ?? '',
        farmId: json['farmId'] as String? ?? '',
        registrationDate: json['registrationDate'] as String?,
        archivedAt: _parseDate(json['archivedAt']),
        createdAt: _parseDate(json['createdAt']),
      );

  static DateTime? _parseDate(Object? value) =>
      value is String ? DateTime.tryParse(value) : null;
}
