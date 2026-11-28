import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../models/article.dart';

class VideoItem {
  final String id;
  final String title;
  final String duration;
  final String thumbnailUrl;
  final String videoUrl;
  final String publishedAt;
  final bool isLive;

  VideoItem({
    required this.id,
    required this.title,
    required this.duration,
    required this.thumbnailUrl,
    required this.videoUrl,
    required this.publishedAt,
    this.isLive = false,
  });
}

class PhotoGalleryItem {
  final String id;
  final String title;
  final String coverUrl;
  final int count;
  final List<String> images;
  final String date;

  PhotoGalleryItem({
    required this.id,
    required this.title,
    required this.coverUrl,
    required this.count,
    required this.images,
    required this.date,
  });
}

class ApiService {
  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;
  ApiService._internal();

  // Web deploy endpoints & Multi-Tenant Configuration
  String _webHost = 'https://newslinks.in';
  String _tenantSlug = 'acps';

  void configureTenant({required String tenantSlug, String? webHost}) {
    _tenantSlug = tenantSlug;
    if (webHost != null && webHost.isNotEmpty) {
      _webHost = webHost;
    }
  }

  String get webHost => _webHost;
  String get tenantSlug => _tenantSlug;
  String get baseUrl => '$_webHost/api';
  String get epaperUrl => '$_webHost/epaper';

  Map<String, String> get headers => {
    'Content-Type': 'application/json',
    'x-tenant-slug': _tenantSlug,
  };

  List<NewsCategory> _cachedCategories = [];

  List<NewsCategory> getFallbackCategories() {
    return [
      NewsCategory(id: 'all', name: 'తాజా వార్తలు', slug: 'all', icon: 'newspaper'),
      NewsCategory(id: 'politics', name: 'రాజకీయాలు', slug: 'politics', icon: 'how_to_vote'),
      NewsCategory(id: 'andhra-pradesh', name: 'రాష్ట్రీయం', slug: 'andhra-pradesh', icon: 'account_balance'),
      NewsCategory(id: 'telangana', name: 'తెలంగాణ', slug: 'telangana', icon: 'location_city'),
      NewsCategory(id: 'crime', name: 'క్రైమ్', slug: 'crime', icon: 'security'),
      NewsCategory(id: 'entertainment', name: 'సినిమా', slug: 'entertainment', icon: 'movie'),
      NewsCategory(id: 'sports', name: 'క్రీడలు', slug: 'sports', icon: 'sports_cricket'),
      NewsCategory(id: 'business', name: 'బిజినెస్', slug: 'business', icon: 'trending_up'),
      NewsCategory(id: 'devotional', name: 'భక్తి', slug: 'devotional', icon: 'temple_hindu'),
      NewsCategory(id: 'national', name: 'జాతీయం', slug: 'national', icon: 'public'),
    ];
  }

  Future<List<NewsCategory>> fetchCategories() async {
    if (_cachedCategories.isNotEmpty) return _cachedCategories;

    try {
      final uri = Uri.parse('$baseUrl/categories');
      final response = await http.get(uri, headers: headers).timeout(const Duration(seconds: 4));
      if (response.statusCode == 200) {
        final decoded = jsonDecode(response.body);
        if (decoded is List) {
          final list = <NewsCategory>[
            NewsCategory(id: 'all', name: 'తాజా వార్తలు', slug: 'all', icon: 'newspaper'),
          ];
          for (final item in decoded) {
            list.add(NewsCategory.fromJson(item));
          }
          _cachedCategories = list;
          return _cachedCategories;
        }
      }
    } catch (e) {
      debugPrint('Failed to fetch categories from server, using fallback: $e');
    }

    _cachedCategories = getFallbackCategories();
    return _cachedCategories;
  }

  Future<List<Article>> fetchArticles({String? categorySlug, int page = 1, int limit = 25}) async {
    final offset = (page - 1) * limit;
    final catParam = categorySlug != null && categorySlug != 'all' ? '&category=$categorySlug' : '';
    final url = '$baseUrl/articles?limit=$limit&offset=$offset$catParam&tenant=$_tenantSlug';

    try {
      final uri = Uri.parse(url);
      final response = await http.get(uri, headers: headers).timeout(const Duration(seconds: 5));
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is Map && data['articles'] is List) {
          final list = (data['articles'] as List)
              .map((item) => Article.fromJson(item))
              .toList();
          if (list.isNotEmpty) return list;
        } else if (data is List) {
          final list = data.map((item) => Article.fromJson(item)).toList();
          if (list.isNotEmpty) return list;
        }
      }
    } catch (e) {
      debugPrint('Live API fetch error, fallback to mock articles: $e');
    }

    // High quality Authentic Telugu Fallback Articles
    final fallbackList = _getTeluguMockArticles();
    if (categorySlug != null && categorySlug != 'all') {
      final filtered = fallbackList.where((a) => a.categorySlug == categorySlug).toList();
      return filtered.isNotEmpty ? filtered : fallbackList;
    }
    return fallbackList;
  }

  Future<List<VideoItem>> fetchVideos() async {
    return [
      VideoItem(
        id: 'live_1',
        title: 'ACPS News లైవ్: ప్రత్యక్ష ప్రసారం | 24x7 తెలుగు తాజా వార్తలు',
        duration: 'LIVE',
        thumbnailUrl: 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&auto=format&fit=crop',
        videoUrl: 'https://www.youtube.com/results?search_query=acps+news+live',
        publishedAt: 'ఇప్పుడే ప్రత్యక్షం',
        isLive: true,
      ),
      VideoItem(
        id: 'v2',
        title: 'రాయలసీమ సాగునీటి ప్రాజెక్టులపై సీఎం చంద్రబాబు ఉన్నతస్థాయి సమీక్ష',
        duration: '04:25',
        thumbnailUrl: 'https://images.unsplash.com/photo-1541888946425-d0fbb186156f?w=800&auto=format&fit=crop',
        videoUrl: '',
        publishedAt: '40 నిమిషాల క్రితం',
      ),
      VideoItem(
        id: 'v3',
        title: 'తిరుమల శ్రీవారి ఆలయంలో భక్తుల రద్దీ.. సర్వదర్శనానికి 14 గంటల సమయం',
        duration: '02:40',
        thumbnailUrl: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=800&auto=format&fit=crop',
        videoUrl: '',
        publishedAt: '2 గంటల క్రితం',
      ),
      VideoItem(
        id: 'v4',
        title: 'ఐపీఎల్ 2026 వేలంలో రికార్డు ధర పలికిన తెలుగు ప్లేయర్లు.. స్పెషల్ రిపోర్ట్',
        duration: '06:12',
        thumbnailUrl: 'https://images.unsplash.com/photo-1531415074868-036b107e775a?w=800&auto=format&fit=crop',
        videoUrl: '',
        publishedAt: '4 గంటల క్రితం',
      ),
      VideoItem(
        id: 'v5',
        title: 'టాలీవుడ్ అగ్ర హీరోల కొత్త సినిమాల అప్డేట్స్.. సంక్రాంతి బాక్సాఫీస్ జోరు',
        duration: '05:50',
        thumbnailUrl: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=800&auto=format&fit=crop',
        videoUrl: '',
        publishedAt: '5 గంటల క్రితం',
      ),
    ];
  }

  Future<List<PhotoGalleryItem>> fetchPhotoGalleries() async {
    return [
      PhotoGalleryItem(
        id: 'p1',
        title: 'అందమైన రాయలసీమ కోటలు, గండికోట గ్రాండ్ కాన్యన్ విహంగ వీక్షణ చిత్రాలు',
        coverUrl: 'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800&auto=format&fit=crop',
        count: 14,
        images: [
          'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800&auto=format&fit=crop',
          'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop',
          'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=800&auto=format&fit=crop',
        ],
        date: '15 నవంబర్, 2026',
      ),
      PhotoGalleryItem(
        id: 'p2',
        title: 'తిరుపతి శ్రీ బాలాజీ బ్రహ్మోత్సవాలు.. కనులవిందుగా స్వర్ణ రథోత్సవం',
        coverUrl: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=800&auto=format&fit=crop',
        count: 18,
        images: [
          'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=800&auto=format&fit=crop',
          'https://images.unsplash.com/photo-1609766857041-ed402ea8069a?w=800&auto=format&fit=crop',
        ],
        date: '14 నవంబర్, 2026',
      ),
      PhotoGalleryItem(
        id: 'p3',
        title: 'టాలీవుడ్ ప్రముఖ తారల దీపావళి వేడుకల ఫోటోషూట్ సందడి',
        coverUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&auto=format&fit=crop',
        count: 12,
        images: [
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&auto=format&fit=crop',
          'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=800&auto=format&fit=crop',
        ],
        date: '13 నవంబర్, 2026',
      ),
    ];
  }

  List<Article> _getTeluguMockArticles() {
    return [
      Article(
        id: '1',
        title: 'కడప ఉక్కు కర్మాగార పనుల వేగవంతానికి ప్రభుత్వం సరికొత్త ప్రణాళిక',
        summary: 'వైఎస్సార్ కడప జిల్లాలో నిర్మిస్తున్న స్టీల్ ప్లాంట్ పనులపై ప్రభుత్వం కీలక సమీక్ష నిర్వహించింది. యువతకు ఉపాధి అవకాశాలు పెంచేందుకు త్వరితగతిన పనులు పూర్తి చేయాలని ఆదేశాలు జారీ చేసింది.',
        body: '''వైఎస్సార్ కడప జిల్లాలో ప్రతిష్టాత్మకంగా చేపట్టిన ఉక్కు కర్మాగారం నిర్మాణ పనుల పురోగతిపై ఉన్నతాధికారులతో ప్రభుత్వం సమీక్ష నిర్వహించింది. 

పరిశ్రమల శాఖ మంత్రి మరియు ఉన్నతాధికారులు ప్రాజెక్టు స్థలాన్ని పరిశీలించి, మౌలిక వసతులు, నీరు, విద్యుత్ సరఫరా మరియు రైల్వే కనెక్టివిటీ పనులను నిర్ణీత గడువులోగా పూర్తి చేయాలని స్పష్టం చేశారు.

స్థానిక నిరుద్యోగ యువతకు ప్రత్యక్షంగా మరియు పరోక్షంగా వేలాది ఉద్యోగావకాశాలు కల్పించడమే ప్రభుత్వ ప్రధాన లక్ష్యమని అధికారులు వెల్లడించారు.''',
        imageUrl: 'https://images.unsplash.com/photo-1504917599217-d4dc5ebe6122?w=800&auto=format&fit=crop',
        categoryName: 'రాష్ట్రీయం',
        categorySlug: 'andhra-pradesh',
        publishedAt: DateTime.now().subtract(const Duration(minutes: 18)),
        isBreaking: true,
        viewCount: 4210,
      ),
      Article(
        id: '2',
        title: 'రాయలసీమ లిఫ్ట్ ఇరిగేషన్: ప్రాజెక్టు పనులపై నిపుణుల కమిటీ కీలక నివేదిక',
        summary: 'రాయలసీమలోని నాలుగు జిల్లాలకు సాగు, తాగునీరు అందించే లక్ష్యంతో చేపట్టిన లిఫ్ట్ ఇరిగేషన్ పనులను వేగవంతం చేయాలని కమిటీ సూచించింది. తుంగభద్ర, కృష్ణా జలాల సమగ్ర వినియోగంపై దృష్టి సారించారు.',
        body: '''రాయలసీమ ప్రాంతంలో శాశ్వత కరవు నివారణే ధ్యేయంగా చేపట్టిన సాగునీటి పథకాలపై జలవనరుల శాఖ నిపుణుల కమిటీ సమగ్ర నివేదికను సమర్పించింది. 

శ్రీశైలం రిజర్వాయర్ నుండి నీటిని ఎత్తిపోసే పనులకు సంబంధించి సాంకేతిక అంశాలను క్షేత్రస్థాయిలో పరిశీలించారు. కర్నూలు, అనంతపురం, కడప, చిత్తూరు జిల్లాల రైతులకు ఖరీఫ్, రబీ సీజన్లలో సాగునీరు సకాలంలో అందేలా రిజర్వాయర్లను అనుసంధానించాలని సూచించారు.''',
        imageUrl: 'https://images.unsplash.com/photo-1541888946425-d0fbb186156f?w=800&auto=format&fit=crop',
        categoryName: 'రాష్ట్రీయం',
        categorySlug: 'andhra-pradesh',
        publishedAt: DateTime.now().subtract(const Duration(minutes: 42)),
        isBreaking: false,
        viewCount: 3120,
      ),
      Article(
        id: '3',
        title: 'భారత్ వర్సెస్ ఆస్ట్రేలియా టెస్ట్ సిరీస్: తెలుగు కుర్రాడికి జాతీయ జట్టులో చోటు!',
        summary: 'బోర్డర్-గవాస్కర్ ట్రోఫీ టెస్ట్ సిరీస్‌కు బీసీసీఐ భారత జట్టును ప్రకటించింది. దేశవాళీ క్రికెట్‌లో పరుగుల వరద పారించిన యువ బ్యాటర్‌కు తొలిసారి పిలుపు లభించింది.',
        body: '''రంజీ ట్రోఫీలో వరుస శతకాలతో సత్తా చాటిన ఆంధ్ర క్రికెట్ అసోసియేషన్ ఆటగాడికి భారత టెస్టు జట్టులో సెలెక్టర్లు స్థానం కల్పించారు.''',
        imageUrl: 'https://images.unsplash.com/photo-1531415074868-036b107e775a?w=800&auto=format&fit=crop',
        categoryName: 'క్రీడలు',
        categorySlug: 'sports',
        publishedAt: DateTime.now().subtract(const Duration(hours: 1, minutes: 20)),
        isBreaking: false,
        viewCount: 8900,
      ),
      Article(
        id: '4',
        title: 'బంగారం ధరల్లో భారీ క్షీణత: 10 గ్రాములకు రూ. 850 తగ్గుదల, కారణాలు ఇవే',
        summary: 'అంతర్జాతీయ మార్కెట్లలో డాలర్ బలపడటంతో పాటు లాభాల స్వీకరణ కారణంగా దేశీయంగా పసిడి ధరలు తగ్గుముఖం పట్టాయి. వివాహాల సీజన్‌లో కొనుగోలుదారులకు భారీ ఊరట లభించినట్లయింది.',
        body: '''గత కొన్ని రోజులుగా ఆకాశాన్ని అంటుతున్న బంగారం ధరలు ఒక్కసారిగా తగ్గుముఖం పట్టాయి. హైదరాబాద్, విజయవాడ బులియన్ మార్కెట్లలో 24 క్యారెట్ల 10 గ్రాముల పసిడి ధర రూ. 850 మేర క్షీణించింది.''',
        imageUrl: 'https://images.unsplash.com/photo-1610375461246-83df859d849d?w=800&auto=format&fit=crop',
        categoryName: 'బిజినెస్',
        categorySlug: 'business',
        publishedAt: DateTime.now().subtract(const Duration(hours: 2, minutes: 15)),
        isBreaking: false,
        viewCount: 6540,
      ),
    ];
  }
}
