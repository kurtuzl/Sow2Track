import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../i18n/translations.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/rise_in.dart';
import '../../state/auth_controller.dart';
import 'user_guide_content.dart';

/// Opens the User Guide for this person (Owner or Caretaker), in their
/// language. Settings → Help & Support → User Guide.
Future<void> openUserGuide(BuildContext context) {
  return Navigator.of(context).push(
    MaterialPageRoute<void>(builder: (_) => const UserGuideScreen()),
  );
}

/// Topics to tap open, each with numbered steps and a tip — the Owner's or
/// the Caretaker's guide. Same words as the website's guide.
class UserGuideScreen extends StatefulWidget {
  const UserGuideScreen({super.key});

  @override
  State<UserGuideScreen> createState() => _UserGuideScreenState();
}

class _UserGuideScreenState extends State<UserGuideScreen> {
  int _open = 0;

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthController>();
    final caretaker = auth.isCaretaker;
    final topics = userGuideFor(caretaker: caretaker, language: auth.language);

    return Scaffold(
      key: const Key('userGuide'),
      backgroundColor: AppColors.neutral50,
      appBar: AppBar(
        backgroundColor: AppColors.white,
        surfaceTintColor: AppColors.white,
        titleSpacing: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              context.t('userGuideLabel'),
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: AppColors.neutral900),
            ),
            Text(
              context.t(caretaker ? 'guideSubtitleCaretaker' : 'guideSubtitleOwner'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ],
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
        children: [
          for (var i = 0; i < topics.length; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: RiseIn(
                delay: Duration(milliseconds: 60 + i * 40),
                child: _TopicCard(
                  number: i + 1,
                  topic: topics[i],
                  open: _open == i,
                  onTap: () => setState(() => _open = _open == i ? -1 : i),
                ),
              ),
            ),
          const SizedBox(height: 6),
          Text(
            context.t(caretaker ? 'guideStillStuckCaretaker' : 'guideStillStuckOwner'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

class _TopicCard extends StatelessWidget {
  const _TopicCard({required this.number, required this.topic, required this.open, required this.onTap});

  final int number;
  final GuideTopic topic;
  final bool open;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.white,
      borderRadius: BorderRadius.circular(14),
      clipBehavior: Clip.antiAlias,
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppColors.neutral100),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            InkWell(
              key: Key('guideTopic-$number'),
              onTap: onTap,
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 56),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  child: Row(
                    children: [
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 300),
                        curve: calmEase,
                        width: 28,
                        height: 28,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: open ? AppColors.emerald600 : AppColors.emerald50,
                          shape: BoxShape.circle,
                        ),
                        child: Text(
                          '$number',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            color: open ? AppColors.white : AppColors.emerald700,
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          topic.title,
                          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                        ),
                      ),
                      AnimatedRotation(
                        turns: open ? 0.5 : 0,
                        duration: const Duration(milliseconds: 300),
                        curve: calmEase,
                        child: const LucideIcon(Lucide.chevronDown, size: 18, color: AppColors.neutral400),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            AnimatedSize(
              duration: const Duration(milliseconds: 300),
              curve: calmEase,
              alignment: Alignment.topCenter,
              child: open ? _TopicBody(topic: topic) : const SizedBox(width: double.infinity),
            ),
          ],
        ),
      ),
    );
  }
}

class _TopicBody extends StatelessWidget {
  const _TopicBody({required this.topic});
  final GuideTopic topic;

  @override
  Widget build(BuildContext context) {
    return Padding(
      key: const Key('guideTopicBody'),
      padding: const EdgeInsets.fromLTRB(54, 0, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < topic.steps.length; i++)
            RiseIn(
              delay: Duration(milliseconds: 40 + i * 50),
              child: Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${i + 1}.',
                      style: const TextStyle(fontSize: 14, height: 1.5, fontWeight: FontWeight.w700, color: AppColors.emerald600),
                    ),
                    const SizedBox(width: 8),
                    Expanded(child: GuideText(topic.steps[i])),
                  ],
                ),
              ),
            ),
          if (topic.kinds.isNotEmpty)
            RiseIn(
              delay: Duration(milliseconds: 40 + topic.steps.length * 50),
              child: Container(
                key: const Key('guideKinds'),
                margin: const EdgeInsets.only(top: 2, bottom: 10),
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
                decoration: BoxDecoration(
                  color: AppColors.blue50,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.blue100),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      topic.kindsTitle ?? '',
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.blue900),
                    ),
                    const SizedBox(height: 4),
                    for (final kind in topic.kinds)
                      Container(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.blue100))),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            GuideText('${kind.what} → ${kind.where}', size: 13),
                            const SizedBox(height: 2),
                            GuideText(kind.how, size: 12, color: AppColors.neutral600),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ),
          RiseIn(
            delay: Duration(milliseconds: 90 + topic.steps.length * 50),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: AppColors.amber50,
                borderRadius: BorderRadius.circular(10),
              ),
              child: GuideText(topic.tip, size: 13, color: AppColors.amber800),
            ),
          ),
        ],
      ),
    );
  }
}

/// A guide line: each `{key}` becomes the app's own (bold) button or page
/// name in the chosen language, so the guide always matches the screen.
class GuideText extends StatelessWidget {
  const GuideText(this.text, {super.key, this.size = 14, this.color = AppColors.neutral800});

  final String text;
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final language = context.watch<AuthController>().language;
    final spans = <TextSpan>[];
    for (final piece in text.split(RegExp(r'(?=\{[A-Za-z0-9]+\})|(?<=\{[A-Za-z0-9]+\})'))) {
      final key = RegExp(r'^\{([A-Za-z0-9]+)\}$').firstMatch(piece)?.group(1);
      final label = key == null ? null : (kTranslations[language]?[key] ?? kTranslations['en']?[key]);
      if (label != null) {
        spans.add(TextSpan(
          text: label.replaceAll(RegExp(r':\s*$'), ''),
          style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.neutral900),
        ));
      } else if (piece.isNotEmpty) {
        spans.add(TextSpan(text: piece));
      }
    }
    return Text.rich(
      TextSpan(children: spans),
      style: TextStyle(fontSize: size, height: 1.5, color: color),
    );
  }
}
