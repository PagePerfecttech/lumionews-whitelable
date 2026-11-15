import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:share_plus/share_plus.dart';
import '../theme/app_theme.dart';
import '../services/api_service.dart';
import '../screens/bookmarks_screen.dart';

class MenuScreen extends StatefulWidget {
  const MenuScreen({super.key});

  @override
  State<MenuScreen> createState() => _MenuScreenState();
}

class _MenuScreenState extends State<MenuScreen> {
  bool _notificationsEnabled = true;
  String _selectedDistrict = 'రాయలసీమ (సమగ్రం)';

  final List<String> _districts = [
    'రాయలసీమ (సమగ్రం)',
    'వైఎస్సార్ కడప',
    'కర్నూలు',
    'అనంతపురం',
    'తిరుపతి',
    'చిత్తూరు',
    'శ్రీ సత్యసాయి',
    'నంద్యాల',
    'అన్నమయ్య',
  ];

  Future<void> _launchUrl(String url) async {
    final uri = Uri.parse(url);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  void _showDistrictDialog() {
    showDialog(
      context: context,
      builder: (context) {
        return AlertDialog(
          title: const Text(
            'మీ జిల్లాను ఎంచుకోండి',
            style: TextStyle(
              fontFamily: AppTheme.fontFamily,
              fontWeight: FontWeight.w700,
            ),
          ),
          content: SizedBox(
            width: double.maxFinite,
            child: ListView.builder(
              shrinkWrap: true,
              itemCount: _districts.length,
              itemBuilder: (context, index) {
                final d = _districts[index];
                return ListTile(
                  title: Text(
                    d,
                    style: TextStyle(
                      fontFamily: AppTheme.fontFamily,
                      fontWeight: _selectedDistrict == d ? FontWeight.w700 : FontWeight.w500,
                      color: _selectedDistrict == d ? AppTheme.primaryRed : AppTheme.darkSlate,
                    ),
                  ),
                  trailing: _selectedDistrict == d
                      ? const Icon(Icons.check_circle, color: AppTheme.primaryRed)
                      : null,
                  onTap: () {
                    setState(() => _selectedDistrict = d);
                    Navigator.pop(context);
                  },
                );
              },
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text(
          'మెనూ & సెట్టింగ్స్',
          style: TextStyle(
            fontFamily: AppTheme.fontFamily,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        children: [
          // Header Card with Branding
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [AppTheme.primaryRed, Color(0xFF991B1B)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(16),
              boxShadow: [
                BoxShadow(
                  color: AppTheme.primaryRed.withValues(alpha: 0.3),
                  blurRadius: 10,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: Image.asset(
                        'assets/images/app_logo.png',
                        width: 48,
                        height: 48,
                        fit: BoxFit.cover,
                        errorBuilder: (context, error, stackTrace) => const CircleAvatar(
                          backgroundColor: Colors.white,
                          radius: 24,
                          child: Text(
                            'ACPS',
                            style: TextStyle(
                              fontFamily: AppTheme.fontFamily,
                              color: AppTheme.primaryRed,
                              fontWeight: FontWeight.w900,
                              fontSize: 14,
                            ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 14),
                    const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'ACPS News',
                          style: TextStyle(
                            fontFamily: AppTheme.fontFamily,
                            color: Colors.white,
                            fontSize: 19,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        Text(
                          'సత్యమే మా ఊపిరి • విశ్వసనీయ వార్తలు',
                          style: TextStyle(
                            fontFamily: AppTheme.fontFamily,
                            color: Colors.white70,
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                InkWell(
                  onTap: _showDistrictDialog,
                  borderRadius: BorderRadius.circular(8),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.18),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            const Icon(Icons.location_on, color: Colors.white, size: 16),
                            const SizedBox(width: 6),
                            Text(
                              'ఎడిషన్: $_selectedDistrict',
                              style: const TextStyle(
                                fontFamily: AppTheme.fontFamily,
                                color: Colors.white,
                                fontWeight: FontWeight.w600,
                                fontSize: 13,
                              ),
                            ),
                          ],
                        ),
                        const Icon(Icons.arrow_drop_down, color: Colors.white),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 20),

          // Main Features
          _buildSectionHeader('ముఖ్యమైన సేవలు'),
          _buildMenuTile(
            icon: Icons.newspaper,
            color: AppTheme.primaryRed,
            title: 'ఈ-పేపర్ (డిజిటల్ ఎడిషన్)',
            subtitle: 'ACPS రోజువారీ దినపత్రిక పేజీలను చదవండి',
            onTap: () => _launchUrl('${ApiService.webHost}/epaper'),
          ),
          _buildMenuTile(
            icon: Icons.bookmark,
            color: AppTheme.primaryCyan,
            title: 'బుక్‌మార్క్‌లు (సేవ్ చేసిన వార్తలు)',
            subtitle: 'ఆఫ్‌లైన్ మరియు తరువాత చదవడానికి',
            onTap: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (context) => const BookmarksScreen()),
              );
            },
          ),
          _buildMenuTile(
            icon: Icons.language,
            color: Colors.indigo,
            title: 'ACPS వెబ్ పోర్టల్',
            subtitle: 'acps.smsinfotek.in ఆన్‌లైన్ వెబ్‌సైట్',
            onTap: () => _launchUrl(ApiService.webHost),
          ),

          const SizedBox(height: 16),

          // App Settings
          _buildSectionHeader('యాప్ సెట్టింగ్స్'),
          Card(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            child: Column(
              children: [
                SwitchListTile(
                  title: const Text(
                    'బ్రేకింగ్ న్యూస్ అలర్ట్స్',
                    style: TextStyle(
                      fontFamily: AppTheme.fontFamily,
                      fontWeight: FontWeight.w600,
                      fontSize: 14.5,
                    ),
                  ),
                  subtitle: const Text(
                    'తాజా ముఖ్యమైన వార్తల నోటిఫికేషన్లు',
                    style: TextStyle(fontFamily: AppTheme.fontFamily, fontSize: 12),
                  ),
                  value: _notificationsEnabled,
                  activeThumbColor: AppTheme.primaryRed,
                  onChanged: (val) {
                    setState(() => _notificationsEnabled = val);
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.share, color: Color(0xFF64748B)),
                  title: const Text(
                    'యాప్‌ను షేర్ చేయండి',
                    style: TextStyle(fontFamily: AppTheme.fontFamily, fontWeight: FontWeight.w600),
                  ),
                  onTap: () {
                    SharePlus.instance.share(
                      ShareParams(
                        text: 'తాజా తెలుగు వార్తల కోసం ACPS News యాప్‌ను డౌన్‌లోడ్ చేసుకోండి: ${ApiService.webHost}',
                      ),
                    );
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.star_rate, color: Colors.amber),
                  title: const Text(
                    'యాప్‌కు రేటింగ్ ఇవ్వండి',
                    style: TextStyle(fontFamily: AppTheme.fontFamily, fontWeight: FontWeight.w600),
                  ),
                  onTap: () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('ధన్యవాదాలు!')),
                    );
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.info_outline, color: Color(0xFF64748B)),
                  title: const Text(
                    'మా గురించి & గోప్యతా విధానం',
                    style: TextStyle(fontFamily: AppTheme.fontFamily, fontWeight: FontWeight.w600),
                  ),
                  subtitle: const Text('వర్షన్ 1.0.0 (ACPS Edition)'),
                  onTap: () => _launchUrl(ApiService.webHost),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
        ],
      ),
    );
  }

  Widget _buildSectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.only(left: 4, bottom: 8),
      child: Text(
        title,
        style: const TextStyle(
          fontFamily: AppTheme.fontFamily,
          fontSize: 14,
          fontWeight: FontWeight.w700,
          color: AppTheme.textSecondary,
        ),
      ),
    );
  }

  Widget _buildMenuTile({
    required IconData icon,
    required Color color,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
  }) {
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      child: ListTile(
        leading: Container(
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(
            color: color.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Icon(icon, color: color, size: 24),
        ),
        title: Text(
          title,
          style: const TextStyle(
            fontFamily: AppTheme.fontFamily,
            fontWeight: FontWeight.w700,
            fontSize: 15,
            color: AppTheme.darkSlate,
          ),
        ),
        subtitle: Text(
          subtitle,
          style: const TextStyle(
            fontFamily: AppTheme.fontFamily,
            fontSize: 12,
            color: AppTheme.textSecondary,
          ),
        ),
        trailing: const Icon(Icons.arrow_forward_ios, size: 14, color: Colors.grey),
        onTap: onTap,
      ),
    );
  }
}
