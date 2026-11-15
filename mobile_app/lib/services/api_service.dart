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

  // You can set this to your local server (e.g. 10.0.2.2:3000 on Android emulator or laptop IP)
  String baseUrl = 'http://localhost:3000/api';

  List<NewsCategory> getCategories() {
    return [
      NewsCategory(id: 'all', name: 'తాజా వార్తలు', slug: 'all', icon: 'newspaper'),
      NewsCategory(id: 'rayalaseema', name: 'రాయలసీమ', slug: 'rayalaseema', icon: 'location_city'),
      NewsCategory(id: 'ap', name: 'ఆంధ్రప్రదేశ్', slug: 'andhra-pradesh', icon: 'account_balance'),
      NewsCategory(id: 'telangana', name: 'తెలంగాణ', slug: 'telangana', icon: 'temple_hindu'),
      NewsCategory(id: 'amaravati', name: 'అమరావతి', slug: 'amaravati', icon: 'domain'),
      NewsCategory(id: 'cinema', name: 'సినిమా', slug: 'cinema', icon: 'movie'),
      NewsCategory(id: 'sports', name: 'క్రీడలు', slug: 'sports', icon: 'sports_cricket'),
      NewsCategory(id: 'national', name: 'జాతీయం', slug: 'national', icon: 'public'),
      NewsCategory(id: 'business', name: 'బిజినెస్', slug: 'business', icon: 'trending_up'),
    ];
  }

  Future<List<Article>> fetchArticles({String? categorySlug, int page = 1}) async {
    // Attempt to hit the local or deployed API first
    try {
      final uri = Uri.parse('$baseUrl/articles?page=$page${categorySlug != null && categorySlug != 'all' ? '&category=$categorySlug' : ''}');
      final response = await http.get(uri).timeout(const Duration(seconds: 3));
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data is List) {
          return data.map((item) => Article.fromJson(item)).toList();
        } else if (data['articles'] is List) {
          return (data['articles'] as List).map((item) => Article.fromJson(item)).toList();
        }
      }
    } catch (e) {
      debugPrint('API call error or offline, fallback to mock data: $e');
    }

    // High quality Authentic Telugu Mock Articles
    final allArticles = _getTeluguMockArticles();

    if (categorySlug != null && categorySlug != 'all') {
      final filtered = allArticles.where((a) => a.categorySlug == categorySlug).toList();
      return filtered.isNotEmpty ? filtered : allArticles;
    }

    return allArticles;
  }

  Future<List<VideoItem>> fetchVideos() async {
    return [
      VideoItem(
        id: 'live_1',
        title: 'సాక్షి టీవీ లైవ్: ప్రత్యక్ష ప్రసారం | 24x7 తెలుగు వార్తా ప్రసారం',
        duration: 'LIVE',
        thumbnailUrl: 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&auto=format&fit=crop',
        videoUrl: 'https://www.youtube.com/watch?v=live',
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
      PhotoGalleryItem(
        id: 'p4',
        title: 'భారత క్రికెట్ జట్టు ట్రైనింగ్ సెషన్.. సరికొత్త వ్యూహాలతో టీమిండియా',
        coverUrl: 'https://images.unsplash.com/photo-1531415074868-036b107e775a?w=800&auto=format&fit=crop',
        count: 9,
        images: [
          'https://images.unsplash.com/photo-1531415074868-036b107e775a?w=800&auto=format&fit=crop',
        ],
        date: '12 నవంబర్, 2026',
      ),
    ];
  }

  List<Article> _getTeluguMockArticles() {
    return [
      Article(
        id: '1',
        title: 'కడప ఉక్కు కర్మాగార పనుల వేగవంతానికి ప్రభుత్వం సరికొత్త ప్రణాళిక',
        summary: 'వైఎస్సార్ కడప జిల్లాలో నిర్మిస్తున్న స్టీల్ ప్లాంట్ పనులపై ప్రభుత్వం కీలక సమీక్ష నిర్వహించింది. రాయలసీమ యువతకు ఉపాధి అవకాశాలు పెంచేందుకు త్వరితగతిన పనులు పూర్తి చేయాలని ఆదేశాలు జారీ చేసింది.',
        body: '''వైఎస్సార్ కడప జిల్లాలో ప్రతిష్టాత్మకంగా చేపట్టిన ఉక్కు కర్మాగారం నిర్మాణ పనుల పురోగతిపై ఉన్నతాధికారులతో ప్రభుత్వం సమీక్ష నిర్వహించింది. 

పరిశ్రమల శాఖ మంత్రి మరియు ఉన్నతాధికారులు ప్రాజెక్టు స్థలాన్ని పరిశీలించి, మౌలిక వసతులు, నీరు, విద్యుత్ సరఫరా మరియు రైల్వే కనెక్టివిటీ పనులను నిర్ణీత గడువులోగా పూర్తి చేయాలని స్పష్టం చేశారు.

రాయలసీమ ప్రాంత సమగ్రాభివృద్ధికి, స్థానిక నిరుద్యోగ యువతకు ప్రత్యక్షంగా మరియు పరోక్షంగా వేలాది ఉద్యోగావకాశాలు కల్పించడమే ప్రభుత్వ ప్రధాన లక్ష్యమని అధికారులు వెల్లడించారు. ఇప్పటికే మొదటి దశ నిర్మాణ పనులకు సంబంధించి టెండర్ల ప్రక్రియ ముగింపు దశకు చేరినట్లు తెలిపారు.''',
        imageUrl: 'https://images.unsplash.com/photo-1504917599217-d4dc5ebe6122?w=800&auto=format&fit=crop',
        categoryName: 'రాయలసీమ',
        categorySlug: 'rayalaseema',
        publishedAt: DateTime.now().subtract(const Duration(minutes: 18)),
        isBreaking: true,
        viewCount: 4210,
      ),
      Article(
        id: '2',
        title: 'రాయలసీమ లిఫ్ట్ ఇరిగేషన్: ప్రాజెక్టు పనులపై నిపుణుల కమిటీ కీలక నివేదిక',
        summary: 'రాయలసీమలోని నాలుగు జిల్లాలకు సాగు, తాగునీరు అందించే లక్ష్యంతో చేపట్టిన లిఫ్ట్ ఇరిగేషన్ పనులను వేగవంతం చేయాలని కమిటీ సూచించింది. తుంగభద్ర, కృష్ణా జలాల సమగ్ర వినియోగంపై దృష్టి సారించారు.',
        body: '''రాయలసీమ ప్రాంతంలో శాశ్వత కరవు నివారణే ధ్యేయంగా చేపట్టిన సాగునీటి పథకాలపై జలవనరుల శాఖ నిపుణుల కమిటీ సమగ్ర నివేదికను సమర్పించింది. 

శ్రీశైలం రిజర్వాయర్ నుండి నీటిని ఎత్తిపోసే పనులకు సంబంధించి సాంకేతిక అంశాలను క్షేత్రస్థాయిలో పరిశీలించారు. కర్నూలు, అనంతపురం, కడప, చిత్తూరు జిల్లాల రైతులకు ఖరీఫ్, రబీ సీజన్లలో సాగునీరు సకాలంలో అందేలా రిజర్వాయర్లను అనుసంధానించాలని సూచించారు.

ఈ ప్రాజెక్టు ద్వారా రాయలసీమను సస్యశ్యామలం చేసి రైతులకు భరోసా కల్పిస్తామని ప్రభుత్వం పునరుద్ఘాటించింది.''',
        imageUrl: 'https://images.unsplash.com/photo-1541888946425-d0fbb186156f?w=800&auto=format&fit=crop',
        categoryName: 'ఆంధ్రప్రదేశ్',
        categorySlug: 'andhra-pradesh',
        publishedAt: DateTime.now().subtract(const Duration(minutes: 42)),
        isBreaking: false,
        viewCount: 3120,
      ),
      Article(
        id: '3',
        title: 'అమరావతి రాజధాని నిర్మాణ పనులకు కేంద్ర ఆర్థిక సాయం.. త్వరలో నిధుల విడుదల',
        summary: 'రాజధాని అమరావతి అభివృద్ధి పనులకు ప్రపంచ బ్యాంకు, ఏడీబీ ఆర్థిక భాగస్వామ్యంతో కూడిన నిధుల కేటాయింపులకు కేంద్రం ఆమోదం తెలిపింది. రోడ్లు, శాసనసభ, హైకోర్టు కాంప్లెక్స్ పనులకు ప్రాధాన్యత.',
        body: '''అమరావతి నిర్మాణ పనులను పునఃప్రారంభించే దిశగా కేంద్ర ప్రభుత్వం నుంచి భారీ ఊరట లభించింది. బహుళజాతి బ్యాంకులైన వరల్డ్ బ్యాంక్ మరియు ఏషియన్ డెవలప్‌మెంట్ బ్యాంక్ (ADB) నుండి రూ. 15,000 కోట్ల రుణ ఒప్పందాల ప్రక్రియ వేగవంతమైంది.

ప్రధానంగా సీడ్ యాక్సెస్ రోడ్డు, వరద నివారణ కాలువలు, మరియు ప్రతిపాదిత ప్రభుత్వ భవనాల టెండర్లను త్వరలోనే పిలవనున్నట్లు సీఆర్‌డీఏ అధికారులు వెల్లడించారు.''',
        imageUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800&auto=format&fit=crop',
        categoryName: 'అమరావతి',
        categorySlug: 'amaravati',
        publishedAt: DateTime.now().subtract(const Duration(hours: 1, minutes: 15)),
        isBreaking: true,
        viewCount: 7850,
      ),
      Article(
        id: '4',
        title: 'తిరుమల శ్రీవారి ఆలయంలో భక్తుల తాకిడి.. వీకెండ్ రద్దీపై టీటీడీ ప్రత్యేక ఏర్పాట్లు',
        summary: 'వారాంతం కావడంతో తిరుమలకు భక్తులు భారీగా పోటెత్తారు. సర్వదర్శనం క్యూలైన్లలో భక్తులకు నిరంతరాయంగా అన్నప్రసాదాలు, పాలు, తాగునీరు అందేలా అధికారులు విస్తృత చర్యలు చేపట్టారు.',
        body: '''కలియుగ ప్రత్యక్ష దైవం తిరుమల శ్రీ వెంకటేశ్వరస్వామి దర్శనార్థం విచ్చేసిన భక్తులతో సప్తగిరులు కిటకిటలాడుతున్నాయి. 

క్యూ కాంప్లెక్స్‌లోని అన్ని కంపార్ట్‌మెంట్లు నిండిపోయి క్యూలైన్ బయటకు విస్తరించింది. సాధారణ భక్తులకు వేగంగా దర్శనం కల్పించేందుకు ప్రత్యేక చర్యలు చేపట్టినట్లు టీటీడీ ఈవో తెలిపారు. భక్తుల రద్దీ దృష్ట్యా వీఐపీ బ్రేక్ దర్శనాలను రద్దు చేసి సామాన్య భక్తులకే ప్రథమ ప్రాధాన్యం ఇస్తున్నట్లు స్పష్టం చేశారు.''',
        imageUrl: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=800&auto=format&fit=crop',
        categoryName: 'రాయలసీమ',
        categorySlug: 'rayalaseema',
        publishedAt: DateTime.now().subtract(const Duration(hours: 2, minutes: 10)),
        isBreaking: false,
        viewCount: 5690,
      ),
      Article(
        id: '5',
        title: 'టాలీవుడ్ భారీ మల్టీస్టారర్ సినిమా టీజర్ విడుదల.. సోషల్ మీడియాలో వ్యూస్ సునామీ',
        summary: 'ప్రముఖ దర్శకుడి దర్శకత్వంలో తెరకెక్కుతున్న ప్రతిష్టాత్మక పాన్-ఇండియా చిత్రం టీజర్‌ను చిత్ర బృందం విడుదల చేసింది. అద్భుతమైన విజువల్స్, నేపథ్య సంగీతంతో ప్రేక్షకులను ఆకట్టుకుంటోంది.',
        body: '''తెలుగు సినీ పరిశ్రమలో ఎంతో ఆసక్తిగా ఎదురుచూస్తున్న పాన్-ఇండియా భారీ బడ్జెట్ సినిమా టీజర్ సరికొత్త రికార్డులను సృష్టిస్తోంది. 

యూట్యూబ్‌లో విడుదలైన 3 గంటల్లోనే 10 మిలియన్లకు పైగా వ్యూస్‌ను సాధించి ట్రెండింగ్‌లో అగ్రస్థానంలో కొనసాగుతోంది. హాలీవుడ్ స్థాయి విజువల్ ఎఫెక్ట్స్, అద్భుతమైన సంగీతం సినిమాపై అంచనాలను రెట్టింపు చేశాయి. ఈ చిత్రం వచ్చే సంక్రాంతి కానుకగా ప్రపంచవ్యాప్తంగా ఐదు భాషల్లో విడుదల కానుంది.''',
        imageUrl: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=800&auto=format&fit=crop',
        categoryName: 'సినిమా',
        categorySlug: 'cinema',
        publishedAt: DateTime.now().subtract(const Duration(hours: 3, minutes: 5)),
        isBreaking: false,
        viewCount: 11420,
      ),
      Article(
        id: '6',
        title: 'భారత్ వర్సెస్ ఆస్ట్రేలియా టెస్ట్ సిరీస్: తెలుగు కుర్రాడికి జాతీయ జట్టులో చోటు!',
        summary: 'బోర్డర్-గవాస్కర్ ట్రోఫీ టెస్ట్ సిరీస్‌కు బీసీసీఐ భారత జట్టును ప్రకటించింది. దేశవాళీ క్రికెట్‌లో పరుగుల వరద పారించిన రాయలసీమకు చెందిన యువ బ్యాటర్‌కు తొలిసారి పిలుపు లభించింది.',
        body: '''రంజీ ట్రోఫీలో వరుస శతకాలతో సత్తా చాటిన ఆంధ్ర క్రికెట్ అసోసియేషన్ ఆటగాడికి భారత టెస్టు జట్టులో సెలెక్టర్లు స్థానం కల్పించారు.

గత రెండు సీజన్లలో అద్భుతమైన సగటుతో 1200కు పైగా పరుగులు చేసిన ఈ యువ క్రీడాకారుడి ఎంపిక పట్ల క్రీడాభిమానులు, రాయలసీమ ప్రజలు హర్షం వ్యక్తం చేస్తున్నారు. ఆస్ట్రేలియా పేస్ పిచ్‌లపై రాణించే సత్తా ఇతనికి ఉందని మాజీ క్రికెటర్లు ప్రశంసిస్తున్నారు.''',
        imageUrl: 'https://images.unsplash.com/photo-1531415074868-036b107e775a?w=800&auto=format&fit=crop',
        categoryName: 'క్రీడలు',
        categorySlug: 'sports',
        publishedAt: DateTime.now().subtract(const Duration(hours: 4)),
        isBreaking: false,
        viewCount: 8900,
      ),
      Article(
        id: '7',
        title: 'బంగారం ధరల్లో భారీ క్షీణత: 10 గ్రాములకు రూ. 850 తగ్గుదల, కారణాలు ఇవే',
        summary: 'అంతర్జాతీయ మార్కెట్లలో డాలర్ బలపడటంతో పాటు లాభాల స్వీకరణ కారణంగా దేశీయంగా పసిడి ధరలు తగ్గుముఖం పట్టాయి. వివాహాల సీజన్‌లో కొనుగోలుదారులకు భారీ ఊరట లభించినట్లయింది.',
        body: '''గత కొన్ని రోజులుగా ఆకాశాన్ని అంటుతున్న బంగారం ధరలు ఒక్కసారిగా తగ్గుముఖం పట్టాయి. హైదరాబాద్, విజయవాడ బులియన్ మార్కెట్లలో 24 క్యారెట్ల 10 గ్రాముల పసిడి ధర రూ. 850 మేర క్షీణించింది.

వెండి ధర కూడా కిలోపై రూ. 1,200 తగ్గింది. అమెరికా ఫెడరల్ రిజర్వ్ వడ్డీ రేట్ల విధానం మరియు ప్రపంచ వాణిజ్య పరిణామాల నేపథ్యంలో రాబోయే రోజుల్లో బంగారం ధరలు మరింత స్థిరీకరణ చెందే అవకాశం ఉందని మార్కెట్ నిపుణులు అంచనా వేస్తున్నారు.''',
        imageUrl: 'https://images.unsplash.com/photo-1610375461246-83df859d849d?w=800&auto=format&fit=crop',
        categoryName: 'బిజినెస్',
        categorySlug: 'business',
        publishedAt: DateTime.now().subtract(const Duration(hours: 5, minutes: 20)),
        isBreaking: false,
        viewCount: 6540,
      ),
    ];
  }
}
