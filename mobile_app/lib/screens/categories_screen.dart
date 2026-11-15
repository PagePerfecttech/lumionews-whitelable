import 'package:flutter/material.dart';
import '../theme/app_theme.dart';
import '../screens/home_screen.dart';

class CategoriesScreen extends StatelessWidget {
  final Function(String categorySlug)? onSelectCategory;

  const CategoriesScreen({super.key, this.onSelectCategory});

  @override
  Widget build(BuildContext context) {
    final categories = [
      {'name': 'రాజకీయాలు', 'en': 'Politics', 'slug': 'politics', 'icon': Icons.how_to_vote, 'color': const Color(0xFFDC2626)},
      {'name': 'రాష్ట్రీయం', 'en': 'Andhra Pradesh', 'slug': 'andhra-pradesh', 'icon': Icons.account_balance, 'color': const Color(0xFF8B5CF6)},
      {'name': 'తెలంగాణ', 'en': 'Telangana', 'slug': 'telangana', 'icon': Icons.location_city, 'color': const Color(0xFFD97706)},
      {'name': 'క్రైమ్', 'en': 'Crime Stories', 'slug': 'crime', 'icon': Icons.security, 'color': const Color(0xFFB91C1C)},
      {'name': 'సినిమా', 'en': 'Entertainment', 'slug': 'entertainment', 'icon': Icons.movie_creation_outlined, 'color': const Color(0xFFEC4899)},
      {'name': 'క్రీడలు', 'en': 'Sports / Cricket', 'slug': 'sports', 'icon': Icons.sports_cricket, 'color': const Color(0xFF10B981)},
      {'name': 'బిజినెస్', 'en': 'Business & Finance', 'slug': 'business', 'icon': Icons.trending_up, 'color': const Color(0xFF3B82F6)},
      {'name': 'భక్తి', 'en': 'Devotional', 'slug': 'devotional', 'icon': Icons.temple_hindu, 'color': const Color(0xFFF59E0B)},
      {'name': 'జాతీయం', 'en': 'National News', 'slug': 'national', 'icon': Icons.public, 'color': const Color(0xFF6366F1)},
      {'name': 'తాజా వార్తలు', 'en': 'All Latest News', 'slug': 'all', 'icon': Icons.bolt, 'color': const Color(0xFFE11D48)},
    ];

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text(
          'విభాగాలు',
          style: TextStyle(
            fontFamily: AppTheme.fontFamily,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      body: GridView.builder(
        padding: const EdgeInsets.all(16),
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 2,
          crossAxisSpacing: 12,
          mainAxisSpacing: 12,
          childAspectRatio: 1.35,
        ),
        itemCount: categories.length,
        itemBuilder: (context, index) {
          final cat = categories[index];
          final color = cat['color'] as Color;

          return Card(
            elevation: 1.5,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () {
                if (onSelectCategory != null) {
                  onSelectCategory!(cat['slug'] as String);
                } else {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (context) => HomeScreen(initialCategorySlug: cat['slug'] as String),
                    ),
                  );
                }
              },
              child: Padding(
                padding: const EdgeInsets.all(14.0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: color.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Icon(
                        cat['icon'] as IconData,
                        color: color,
                        size: 24,
                      ),
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          cat['name'] as String,
                          style: const TextStyle(
                            fontFamily: AppTheme.fontFamily,
                            fontSize: 16.5,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.darkSlate,
                            height: 1.25,
                          ),
                        ),
                        Text(
                          cat['en'] as String,
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppTheme.textSecondary,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
