/// A farm owned by the signed-in Owner. Mirrors the backend
/// `farmContext.serializeFarm` shape (storage uses farmName/address/phone; the
/// API maps them to name/location/contactNumber). Farms are archived, never
/// deleted.
class Farm {
  const Farm({
    required this.id,
    required this.name,
    required this.location,
    required this.contactNumber,
    required this.description,
    required this.status,
    required this.ownerId,
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String name;
  final String location;
  final String contactNumber;
  final String description;

  /// `active` or `archived`.
  final String status;
  final String ownerId;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  bool get archived => status == 'archived';
  bool get active => status == 'active';

  factory Farm.fromJson(Map<String, dynamic> json) => Farm(
        id: json['id'] as String? ?? '',
        name: json['name'] as String? ?? '',
        location: json['location'] as String? ?? '',
        contactNumber: json['contactNumber'] as String? ?? '',
        description: json['description'] as String? ?? '',
        status: json['status'] as String? ?? 'active',
        ownerId: json['ownerId'] as String? ?? '',
        createdAt: _parseDate(json['createdAt']),
        updatedAt: _parseDate(json['updatedAt']),
      );

  static DateTime? _parseDate(Object? value) =>
      value is String ? DateTime.tryParse(value) : null;
}
