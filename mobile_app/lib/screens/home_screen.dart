import 'package:flutter/material.dart';
import '../models/article.dart';
import '../theme/app_theme.dart';
import '../services/api_service.dart';
import '../services/location_service.dart';
import '../widgets/news_card_item.dart';
import 'package:url_launcher/url_launcher.dart';

class HomeScreen extends StatefulWidget {
  final String? initialCategorySlug;

  const HomeScreen({super.key, this.initialCategorySlug});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final ApiService _apiService = ApiService();
  final PageController _pageController = PageController();

  List<NewsCategory> _categories = [];
  String _selectedCategorySlug = 'all';
  List<Article> _articles = [];
  bool _isLoading = true;
  int _currentIndex = 0;

  @override
  void initState() {
    super.initState();
    if (widget.initialCategorySlug != null) {
      _selectedCategorySlug = widget.initialCategorySlug!;
    }
    _categories = _apiService.getFallbackCategories();
    _loadInitialData();
  }

  Future<void> _loadInitialData() async {
    final liveCats = await _apiService.fetchCategories();
    if (mounted) {
      setState(() {
        _categories = liveCats;
      });
    }
    await _loadArticles();
  }

  Future<void> _loadArticles() async {
    setState(() => _isLoading = true);
    final list = await _apiService.fetchArticles(categorySlug: _selectedCategorySlug);
    if (mounted) {
      setState(() {
        _articles = list;
        _isLoading = false;
        _currentIndex = 0;
      });
      if (_pageController.hasClients) {
        _pageController.jumpToPage(0);
      }
    }
  }

  void _onCategorySelected(String slug) {
    if (_selectedCategorySlug == slug) return;
    setState(() {
      _selectedCategorySlug = slug;
    });
    _loadArticles();
  }

  Future<void> _openEpaper() async {
    final uri = Uri.parse(_apiService.epaperUrl);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF1F5F9),
      appBar: PreferredSize(
        preferredSize: const Size.fromHeight(60),
        child: AppBar(
          elevation: 1,
          backgroundColor: Colors.white,
          titleSpacing: 14,
          title: Row(
            children: [
              // ACPS Brand Icon / Logo from IconKitchen
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: Image.asset(
                  'assets/images/app_logo.png',
                  width: 38,
                  height: 38,
                  fit: BoxFit.cover,
                  errorBuilder: (context, error, stackTrace) => Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppTheme.primaryRed,
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: const Text(
                      'ACPS',
                      style: TextStyle(
                        fontFamily: AppTheme.fontFamily,
                        fontSize: 18,
                        fontWeight: FontWeight.w900,
                        color: Colors.white,
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              // App edition title with auto-detected location
              ValueListenableBuilder<String>(
                valueListenable: LocationService().currentDistrict,
                builder: (context, district, child) {
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text(
                        'ACPS న్యూస్',
                        style: TextStyle(
                          fontFamily: AppTheme.fontFamily,
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: AppTheme.darkSlate,
                        ),
                      ),
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.location_on, size: 11, color: AppTheme.primaryRed),
                          const SizedBox(width: 2),
                          Text(
                            district,
                            style: const TextStyle(
                              fontFamily: AppTheme.fontFamily,
                              fontSize: 10.5,
                              fontWeight: FontWeight.w600,
                              color: AppTheme.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ],
                  );
                },
              ),
            ],
          ),
          actions: [
            // e-Paper Action Chip
            InkWell(
              onTap: _openEpaper,
              borderRadius: BorderRadius.circular(20),
              child: Container(
                margin: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppTheme.primaryRed.withValues(alpha: 0.3)),
                ),
                child: const Row(
                  children: [
                    Icon(Icons.newspaper, color: AppTheme.primaryRed, size: 14),
                    SizedBox(width: 4),
                    Text(
                      'ఈ-పేపర్',
                      style: TextStyle(
                        fontFamily: AppTheme.fontFamily,
                        color: AppTheme.primaryRed,
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            IconButton(
              icon: const Icon(Icons.refresh, color: AppTheme.darkSlate),
              tooltip: 'తాజాకరించు',
              onPressed: _loadArticles,
            ),
          ],
        ),
      ),
      body: Column(
        children: [
          // Horizontal Category Strip
          Container(
            height: 46,
            color: Colors.white,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              itemCount: _categories.length,
              separatorBuilder: (context, index) => const SizedBox(width: 8),
              itemBuilder: (context, index) {
                final cat = _categories[index];
                final isSelected = cat.slug == _selectedCategorySlug;

                return ChoiceChip(
                  label: Text(
                    cat.name,
                    style: TextStyle(
                      fontFamily: AppTheme.fontFamily,
                      fontSize: 13,
                      fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                      color: isSelected ? Colors.white : AppTheme.darkSlate,
                    ),
                  ),
                  selected: isSelected,
                  selectedColor: AppTheme.primaryCyan,
                  backgroundColor: const Color(0xFFF1F5F9),
                  showCheckmark: false,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(20),
                    side: BorderSide(
                      color: isSelected ? AppTheme.primaryCyan : Colors.transparent,
                    ),
                  ),
                  onSelected: (selected) {
                    if (selected) {
                      _onCategorySelected(cat.slug);
                    }
                  },
                );
              },
            ),
          ),

          // Main Vertical Swipeable PageView News Deck
          Expanded(
            child: _isLoading
                ? const Center(
                    child: CircularProgressIndicator(color: AppTheme.primaryRed),
                  )
                : _articles.isEmpty
                    ? Center(
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            const Icon(Icons.article_outlined, size: 64, color: Colors.grey),
                            const SizedBox(height: 12),
                            const Text(
                              'ఈ విభాగంలో వార్తలు లేవు',
                              style: TextStyle(
                                fontFamily: AppTheme.fontFamily,
                                fontSize: 16,
                                color: AppTheme.textSecondary,
                              ),
                            ),
                            const SizedBox(height: 12),
                            ElevatedButton(
                              onPressed: () => _onCategorySelected('all'),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppTheme.primaryRed,
                                foregroundColor: Colors.white,
                              ),
                              child: const Text('అన్ని వార్తలు చూడండి'),
                            ),
                          ],
                        ),
                      )
                    : Stack(
                        children: [
                          PageView.builder(
                            controller: _pageController,
                            scrollDirection: Axis.vertical,
                            itemCount: _articles.length,
                            onPageChanged: (index) {
                              setState(() {
                                _currentIndex = index;
                              });
                            },
                            itemBuilder: (context, index) {
                              return NewsCardItem(
                                article: _articles[index],
                              );
                            },
                          ),

                          // Vertical Page indicator floating badge
                          Positioned(
                            right: 18,
                            top: 20,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: Colors.black.withValues(alpha: 0.5),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Text(
                                '${_currentIndex + 1} / ${_articles.length}',
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
          ),
        ],
      ),
    );
  }
}
