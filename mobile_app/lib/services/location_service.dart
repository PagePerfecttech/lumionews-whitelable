import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';

class LocationService {
  static final LocationService _instance = LocationService._internal();
  factory LocationService() => _instance;
  LocationService._internal();

  static const String _prefKey = 'acps_user_district_v1';
  final ValueNotifier<String> currentDistrict = ValueNotifier<String>('రాయలసీమ (సమగ్రం)');
  bool _initialized = false;

  Future<void> init() async {
    if (_initialized) return;
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_prefKey);
    if (saved != null && saved.isNotEmpty) {
      currentDistrict.value = saved;
    }
    _initialized = true;

    // Run auto-detection asynchronously in background
    autoDetectDistrict();
  }

  Future<void> setDistrict(String district) async {
    currentDistrict.value = district;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefKey, district);
  }

  Future<String> autoDetectDistrict() async {
    // 1. Try IP Geolocation (Zero prompt, instant)
    try {
      final res = await http.get(Uri.parse('https://ipapi.co/json/')).timeout(const Duration(seconds: 3));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        final city = (data['city'] ?? '').toString().toLowerCase();
        final region = (data['region'] ?? '').toString().toLowerCase();
        final mapped = _mapCityToTeluguDistrict('$city $region');
        if (mapped != null) {
          await setDistrict(mapped);
          return mapped;
        }
      }
    } catch (e) {
      debugPrint('IP location check failed: $e');
    }

    // 2. Try GPS if permission already granted
    try {
      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.always || permission == LocationPermission.whileInUse) {
        final pos = await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(
            accuracy: LocationAccuracy.low,
            timeLimit: Duration(seconds: 4),
          ),
        );
        final district = _matchCoordinatesToDistrict(pos.latitude, pos.longitude);
        if (district != null) {
          await setDistrict(district);
          return district;
        }
      }
    } catch (e) {
      debugPrint('GPS check failed: $e');
    }

    return currentDistrict.value;
  }

  String? _mapCityToTeluguDistrict(String locationText) {
    final lower = locationText.toLowerCase();
    if (lower.contains('tirupati') || lower.contains('chittoor')) return 'తిరుపతి';
    if (lower.contains('kadapa') || lower.contains('cuddapah')) return 'వైఎస్సార్ కడప';
    if (lower.contains('kurnool')) return 'కర్నూలు';
    if (lower.contains('nandyal')) return 'నంద్యాల';
    if (lower.contains('anantapur') || lower.contains('hindupur')) return 'అనంతపురం';
    if (lower.contains('sathya sai') || lower.contains('puttaparthi')) return 'శ్రీ సత్యసాయి';
    if (lower.contains('hyderabad') || lower.contains('secunderabad')) return 'హైదరాబాద్';
    if (lower.contains('vijayawada') || lower.contains('guntur') || lower.contains('amaravati')) return 'అమరావతి';
    if (lower.contains('visakhapatnam') || lower.contains('vizag')) return 'విశాఖపట్నం';
    return null;
  }

  String? _matchCoordinatesToDistrict(double lat, double lng) {
    // Rayalaseema coordinate bounds
    if (lat >= 13.3 && lat <= 14.1 && lng >= 78.8 && lng <= 79.9) return 'తిరుపతి';
    if (lat >= 14.0 && lat <= 15.1 && lng >= 78.0 && lng <= 79.3) return 'వైఎస్సార్ కడప';
    if (lat >= 15.0 && lat <= 16.2 && lng >= 76.9 && lng <= 78.8) return 'కర్నూలు';
    if (lat >= 14.0 && lat <= 15.3 && lng >= 76.7 && lng <= 78.1) return 'అనంతపురం';
    if (lat >= 17.0 && lat <= 17.7 && lng >= 78.2 && lng <= 78.7) return 'హైదరాబాద్';
    if (lat >= 16.2 && lat <= 16.7 && lng >= 80.3 && lng <= 80.8) return 'అమరావతి';
    return 'రాయలసీమ (సమగ్రం)';
  }
}
