import 'package:flutter/material.dart';
import '../theme/app_theme.dart';
import '../screens/home_screen.dart';

class CategoriesScreen extends StatelessWidget {
  final Function(String categorySlug)? onSelectCategory;

  const CategoriesScreen({super.key, this.onSelectCategory});

  @override
  Widget build(BuildContext context) {
    final categories = [
      {'name': 'ఆంధ్రప్రదేశ్', 'en': 'Andhra Pradesh', 'slug': 'andhra-pradesh', 'icon': Icons.account_balance, 'color': const Color(0xFFE11D48)},
      {'name': 'తెలంగాణ', 'en': 'Telangana', 'slug': 'telangana', 'icon': Icons.temple_hindu, 'color': const Color(0xFFD97706)},
      {'name': 'రాయలసీమ', 'en': 'Rayalaseema', 'slug': 'rayalaseema', 'icon': Icons.landscape, 'color': const Color(0xFF0288D1)},
      {'name': 'అమరావతి', 'en': 'Amaravati', 'slug': 'amaravati', 'icon': Icons.apartment, 'color': const Color(0xFF7C3AED)},
      {'name': 'సినిమా', 'en': 'Cinema / Tollywood', 'slug': 'cinema', 'icon': Icons.movie_creation_outlined, 'color': const Color(0xFFDB2777)},
      {'name': 'క్రీడలు', 'en': 'Sports / Cricket', 'slug': 'sports', 'icon': Icons.sports_cricket, 'color': const Color(0xFF16A34A)},
      {'name': 'జాతీయం', 'en': 'National News', 'slug': 'national', 'icon': Icons.public, 'color': const Color(0xFF2563EB)},
      {'name': 'బిజినెస్', 'en': 'Business & Finance', 'slug': 'business', 'icon': Icons.trending_up, 'color': const Color(0xFF0D9488)},
      {'name': 'క్రైమ్', 'en': 'Crime Stories', 'slug': 'crime', 'icon': Icons.security, 'color': const Color(0xFFDC2626)},
      {'name': 'ఆరోగ్యం', 'en': 'Health & Fitness', 'slug': 'health', 'icon': Icons.favorite_border, 'color': const Color(0xFFEA580C)},
      {'name': 'విద్య - ఉద్యోగాలు', 'en': 'Education & Jobs', 'slug': 'education', 'icon': Icons.school_outlined, 'color': const Color(0xFF4F46E5)},
      {'name': 'తాజా వార్తలు', 'en': 'Latest Breaking', 'slug': 'all', 'icon': Icons.bolt, 'color': const Color(0xFFCA8A04)},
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
