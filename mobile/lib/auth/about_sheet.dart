import 'package:flutter/material.dart';
import '../shared/widgets/scroll_hint.dart';

import '../core/motion.dart';
import '../shared/widgets/phone_scale.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../shared/widgets/app_logo.dart';
import '../shared/widgets/health_icon.dart';
import '../shared/widgets/farm_icon.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/pig_icons.dart';
import '../shared/widgets/role_selector.dart';

/// The About sheet's three tabs.
enum AboutTab { features, roles, howTo }

Future<void> showAboutSow2TrackSheet(
  BuildContext context, {
  AboutTab tab = AboutTab.features,
  SignUpRole role = SignUpRole.owner,
}) {
  return showModalBottomSheet<void>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.4),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (sheetContext) => ConstrainedBox(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(sheetContext).size.height * 0.95,
      ),
      // The mockup's size on this phone (see PhoneScale.drawnFor).
      child: PhoneScale(
        drawnFor: 360,
        child: _AboutSheet(tab: tab, role: role),
      ),
    ),
  );
}

class _AboutSheet extends StatefulWidget {
  const _AboutSheet({required this.tab, required this.role});

  final AboutTab tab;
  final SignUpRole role;

  @override
  State<_AboutSheet> createState() => _AboutSheetState();
}

class _AboutSheetState extends State<_AboutSheet> {
  late AboutTab _tab = widget.tab;
  late SignUpRole _role = widget.role;
  int _step = 0;

  @override
  Widget build(BuildContext context) {
    final owner = _role == SignUpRole.owner;
    final Widget body = switch (_tab) {
      AboutTab.features =>
        owner ? const _OwnerFeatures() : const _CaretakerFeatures(),
      AboutTab.roles => const _RolesTable(),
      AboutTab.howTo =>
        owner
            ? _OwnerHowTo(
                step: _step,
                onStep: (s) => setState(() => _step = s),
                onDone: () => Navigator.of(context).maybePop(),
              )
            : const _CaretakerHowTo(),
    };

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          margin: const EdgeInsets.only(top: 8),
          width: 40,
          height: 4,
          decoration: BoxDecoration(
            color: AppColors.neutral300,
            borderRadius: BorderRadius.circular(999),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
          child: Row(
            children: [
              const AppLogo(size: 40, borderRadius: 12),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t('aboutAppTitle'),
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: AppColors.neutral900,
                      ),
                    ),
                    Text(
                      context.t('aboutSubtitle'),
                      style: const TextStyle(
                        fontSize: 13,
                        color: AppColors.neutral600,
                      ),
                    ),
                  ],
                ),
              ),
              Material(
                color: AppColors.neutral100,
                borderRadius: BorderRadius.circular(10),
                child: InkWell(
                  borderRadius: BorderRadius.circular(10),
                  onTap: () => Navigator.of(context).maybePop(),
                  child: SizedBox(
                    width: 38,
                    height: 38,
                    child: Center(
                      child: LucideIcon(
                        Lucide.x,
                        size: 18,
                        color: AppColors.neutral600,
                        semanticLabel: MaterialLocalizations.of(context)
                            .closeButtonLabel,
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          child: _Segmented(
            labels: [
              context.t('aboutTabFeatures'),
              context.t('aboutTabRoles'),
              context.t('aboutTabHowTo'),
            ],
            index: _tab.index,
            onTap: (i) => setState(() => _tab = AboutTab.values[i]),
          ),
        ),
        if (_tab != AboutTab.roles)
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    context.t('aboutShowingFor'),
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.neutral600,
                    ),
                  ),
                ),
                _RolePill(
                  role: _role,
                  onChanged: (r) => setState(() => _role = r),
                ),
              ],
            ),
          ),
        Flexible(
          child: HintedScrollView(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
            child: body,
          ),
        ),
        Container(
          width: double.infinity,
          padding: EdgeInsets.fromLTRB(
            20,
            12,
            20,
            12 + MediaQuery.of(context).padding.bottom,
          ),
          decoration: const BoxDecoration(
            color: AppColors.neutral50,
            border: Border(top: BorderSide(color: AppColors.neutral100)),
          ),
          child: Text(
            context.t('aboutFooter'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
          ),
        ),
      ],
    );
  }
}

/// Grey track with a white pill on the picked item (the About tabs).
/// A step's name under its circle: wraps between words ("Check kung
/// buntis"), and a single long word ("Pagbubuntis") shrinks a little to fit
/// instead of breaking in the middle.
class _StepName extends StatelessWidget {
  const _StepName(this.text, {required this.style});

  final String text;
  final TextStyle style;

  @override
  Widget build(BuildContext context) {
    final label = Text(text, textAlign: TextAlign.center, style: style);
    return text.contains(' ')
        ? label
        : Padding(
            // A little air so two long neighbours don't touch.
            padding: const EdgeInsets.symmetric(horizontal: 2),
            child: FittedBox(fit: BoxFit.scaleDown, child: label),
          );
  }
}

class _Segmented extends StatelessWidget {
  const _Segmented({
    required this.labels,
    required this.index,
    required this.onTap,
  });

  final List<String> labels;
  final int index;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: AppColors.neutral100,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        children: [
          for (var i = 0; i < labels.length; i++)
            Expanded(
              child: GestureDetector(
                key: Key('aboutTab-$i'),
                behavior: HitTestBehavior.opaque,
                onTap: () => onTap(i),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  height: 36,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: i == index ? AppColors.white : Colors.transparent,
                    borderRadius: BorderRadius.circular(9),
                    boxShadow: i == index
                        ? const [
                            BoxShadow(
                              color: Color(0x14000000),
                              blurRadius: 2,
                              offset: Offset(0, 1),
                            ),
                          ]
                        : null,
                  ),
                  // Like the mockup: a long tab name (TL) wraps to two lines.
                  child: Text(
                    labels[i],
                    maxLines: 2,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 13.5,
                      height: 1.15,
                      fontWeight: FontWeight.w600,
                      color: i == index
                          ? AppColors.neutral900
                          : AppColors.neutral600,
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// "Showing for [Owner] [Caretaker]" — styled like the EN/TL switch.
class _RolePill extends StatelessWidget {
  const _RolePill({required this.role, required this.onChanged});

  final SignUpRole role;
  final ValueChanged<SignUpRole> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget option(SignUpRole r, String label) {
      final on = r == role;
      return GestureDetector(
        key: Key('aboutRole-${r.name}'),
        onTap: () => onChanged(r),
        child: Container(
          height: 28,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: on ? AppColors.emerald600 : Colors.transparent,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: on ? AppColors.white : AppColors.neutral600,
            ),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: AppColors.neutral100,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          option(SignUpRole.owner, context.t('authRoleOwner')),
          option(SignUpRole.caretaker, context.t('authRoleCaretaker')),
        ],
      ),
    );
  }
}

// ---- Features ----

class _GroupTitle extends StatelessWidget {
  const _GroupTitle(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 4),
    child: Row(
      children: [
        Container(
          width: 6,
          height: 6,
          decoration: const BoxDecoration(
            color: AppColors.emerald600,
            shape: BoxShape.circle,
          ),
        ),
        const SizedBox(width: 8),
        Text(
          text.toUpperCase(),
          style: const TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.6,
            color: AppColors.neutral600,
          ),
        ),
      ],
    ),
  );
}

/// Icon tile + title + one line.
class _FeatureRow extends StatelessWidget {
  const _FeatureRow({
    required this.icon,
    required this.title,
    required this.text,
  });

  final Widget icon;
  final String title;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: Row(
      children: [
        _IconTile(child: icon),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral900,
                ),
              ),
              Text(
                text,
                style: const TextStyle(
                  fontSize: 12.5,
                  color: AppColors.neutral600,
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _IconTile extends StatelessWidget {
  const _IconTile({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Container(
    width: 32,
    height: 32,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: AppColors.emerald50,
      borderRadius: BorderRadius.circular(9),
    ),
    child: IconTheme(
      data: const IconThemeData(color: AppColors.emerald600, size: 17),
      child: child,
    ),
  );
}

Widget _icon(LucideGlyph g) => Builder(
  builder: (context) =>
      LucideIcon(g, size: 17, color: IconTheme.of(context).color),
);

class _Note extends StatelessWidget {
  const _Note(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
    decoration: BoxDecoration(
      color: AppColors.neutral50,
      borderRadius: BorderRadius.circular(10),
    ),
    child: Text(
      text,
      style: const TextStyle(
        fontSize: 12,
        height: 1.45,
        color: AppColors.neutral600,
      ),
    ),
  );
}

/// "Always" (green) / "If given" (blue) — matches the Roles table.
class AccessTag extends StatelessWidget {
  const AccessTag({super.key, required this.always, this.who = false});

  final bool always;

  /// The caretaker's guide: "Anyone" / "Only you" instead.
  final bool who;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
    decoration: BoxDecoration(
      color: always ? AppColors.emerald100 : AppColors.blue100,
      borderRadius: BorderRadius.circular(999),
    ),
    // One line always ("Kung ibinigay" shrinks a little rather than wrap).
    child: FittedBox(
      fit: BoxFit.scaleDown,
      child: Text(
        context.t(
          who
              ? (always ? 'aboutAnyone' : 'aboutOnlyYou')
              : (always ? 'aboutAlways' : 'aboutIfGiven'),
        ),
        maxLines: 1,
        softWrap: false,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: always ? AppColors.emerald800 : AppColors.blue700,
        ),
      ),
    ),
  );
}

/// The Owner's phone menu (no Dashboard / Sow Analytics — those are Web).
class _OwnerFeatures extends StatelessWidget {
  const _OwnerFeatures();

  @override
  Widget build(BuildContext context) {
    return Column(
      key: const Key('aboutFeaturesOwner'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _GroupTitle(context.t('aboutGroupSows')),
        _FeatureRow(
          icon: _icon(farmGlyph),
          title: context.t('navHome'),
          text: context.t('aboutFeatBreeding'),
        ),
        _FeatureRow(
          icon: _icon(Lucide.piggyBank),
          title: context.t('navSowBoarManagement'),
          text: context.t('aboutFeatSowsBoars'),
        ),
        const SizedBox(height: 10),
        _GroupTitle(context.t('aboutGroupHealth')),
        _FeatureRow(
          icon: _icon(healthGlyph),
          title: context.t('healthPageTitle'),
          text: context.t('aboutFeatHealth'),
        ),
        _FeatureRow(
          icon: _icon(Lucide.syringe),
          title: context.t('navCare'),
          text: context.t('aboutFeatCare'),
        ),
        const SizedBox(height: 10),
        _GroupTitle(context.t('aboutGroupDaily')),
        _FeatureRow(
          icon: _icon(Lucide.calendar),
          title: context.t('navCalendar'),
          text: context.t('aboutFeatCalendar'),
        ),
        _FeatureRow(
          icon: _icon(Lucide.squareCheckBig),
          title: context.t('navTasks'),
          text: context.t('aboutFeatTasks'),
        ),
        _FeatureRow(
          icon: _icon(Lucide.users),
          title: context.t('navCaretaker'),
          text: context.t('aboutFeatTeam'),
        ),
        const SizedBox(height: 10),
        _Note(context.t('aboutWebNote')),
      ],
    );
  }
}

/// The caretaker's phone menu.
class _CaretakerFeatures extends StatelessWidget {
  const _CaretakerFeatures();

  @override
  Widget build(BuildContext context) {
    return Column(
      key: const Key('aboutFeaturesCaretaker'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _GroupTitle(context.t('aboutGroupSows')),
        _FeatureRow(
          icon: _icon(farmGlyph),
          title: context.t('navHome'),
          text: context.t('aboutFeatCtBreeding'),
        ),
        _FeatureRow(
          icon: _icon(Lucide.piggyBank),
          title: context.t('aboutFeatCtSowsTitle'),
          text: context.t('aboutFeatCtSows'),
        ),
        const SizedBox(height: 10),
        _GroupTitle(context.t('aboutGroupHealth')),
        _FeatureRow(
          icon: _icon(healthGlyph),
          title: context.t('healthPageTitle'),
          text: context.t('aboutFeatHealth'),
        ),
        _FeatureRow(
          icon: _icon(Lucide.syringe),
          title: context.t('navCare'),
          text: context.t('aboutFeatCtCare'),
        ),
        const SizedBox(height: 10),
        _GroupTitle(context.t('aboutGroupDailyCt')),
        _FeatureRow(
          icon: _icon(Lucide.calendar),
          title: context.t('navCalendar'),
          text: context.t('aboutFeatCalendar'),
        ),
        _FeatureRow(
          icon: _icon(Lucide.squareCheckBig),
          title: context.t('navTasks'),
          text: context.t('aboutFeatCtTasks'),
        ),
      ],
    );
  }
}

// ---- Roles ----

enum _Can { yes, given, no }

class _RolesTable extends StatelessWidget {
  const _RolesTable();

  @override
  Widget build(BuildContext context) {
    Widget head(String text, Color dot) => Container(
      color: AppColors.neutral50,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      child: Row(
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text.toUpperCase(),
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w700,
                letterSpacing: 0.5,
                color: AppColors.neutral600,
              ),
            ),
          ),
        ],
      ),
    );
    Widget mark(_Can can) => switch (can) {
      _Can.yes => const LucideIcon(
        Lucide.check,
        size: 16,
        color: AppColors.emerald600,
        strokeWidth: 2.5,
      ),
      _Can.given => const AccessTag(always: false),
      _Can.no => const Text('—', style: TextStyle(color: AppColors.neutral400)),
    };
    Widget row(String what, _Can caretaker) => Container(
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.neutral100)),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
      child: Row(
        children: [
          Expanded(
            child: Text(
              what,
              style: const TextStyle(fontSize: 13, color: AppColors.neutral800),
            ),
          ),
          SizedBox(width: 60, child: Center(child: mark(_Can.yes))),
          SizedBox(width: 76, child: Center(child: mark(caretaker))),
        ],
      ),
    );

    return Container(
      key: const Key('aboutRolesTable'),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            child: Row(
              children: [
                const Expanded(child: SizedBox.shrink()),
                SizedBox(
                  width: 60,
                  child: Text(
                    context.t('authRoleOwner'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral700,
                    ),
                  ),
                ),
                SizedBox(
                  width: 76,
                  child: Text(
                    context.t('authRoleCaretaker'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral700,
                    ),
                  ),
                ),
              ],
            ),
          ),
          head(context.t('aboutRolesBoth'), AppColors.emerald600),
          row(context.t('aboutRoleSeeSows'), _Can.yes),
          row(context.t('aboutRoleChecks'), _Can.yes),
          head(context.t('aboutRolesGiven'), AppColors.blue500),
          row(context.t('aboutRoleFarrowing'), _Can.given),
          row(context.t('aboutRoleWeaning'), _Can.given),
          row(context.t('aboutRoleCareGiven'), _Can.given),
          row(context.t('aboutRoleTasks'), _Can.given),
          head(context.t('aboutRolesOwner'), AppColors.neutral400),
          row(context.t('aboutRoleRegister'), _Can.no),
          row(context.t('aboutRoleBreeding'), _Can.no),
          row(context.t('aboutRolePlanCare'), _Can.no),
          row(context.t('aboutRoleInvite'), _Can.no),
        ],
      ),
    );
  }
}

// ---- How to use ----

/// The sow's list a step leaves her in (the web's stage pills).
const _stageColors = <String, (Color, Color, Color)>{
  'open': (AppColors.blue100, AppColors.blue800, AppColors.blue600),
  'awaiting': (AppColors.amber100, AppColors.amber800, AppColors.amber500),
  'gestation': (
    AppColors.emerald100,
    AppColors.emerald800,
    AppColors.emerald600,
  ),
  'after': (AppColors.pink100, AppColors.pink700, AppColors.pink500),
};
const _stageLabels = {
  'open': 'aboutStageOpen',
  'awaiting': 'aboutStageAwaiting',
  'gestation': 'aboutStageGestation',
  'after': 'aboutStageAfter',
};
const _ownerSteps = <List<String>>[
  ['open'],
  ['awaiting'],
  ['gestation'],
  ['gestation'],
  ['after', 'open'],
];

class _OwnerHowTo extends StatelessWidget {
  const _OwnerHowTo({
    required this.step,
    required this.onStep,
    required this.onDone,
  });

  final int step;
  final ValueChanged<int> onStep;
  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    final n = step + 1;
    final stages = _ownerSteps[step];
    final first = _stageColors[stages.first]!;
    List<String> list(String key) => context.t(key).split('|');
    final last = step == _ownerSteps.length - 1;

    Widget pill(String stage) {
      final c = _stageColors[stage]!;
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
        decoration: BoxDecoration(
          color: c.$1,
          borderRadius: BorderRadius.circular(999),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 7,
              height: 7,
              decoration: BoxDecoration(color: c.$3, shape: BoxShape.circle),
            ),
            const SizedBox(width: 6),
            Text(
              context.t(_stageLabels[stage]!),
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: c.$2,
              ),
            ),
          ],
        ),
      );
    }

    Widget bullets(List<String> items, Color color) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final item in items)
          Padding(
            padding: const EdgeInsets.only(bottom: 3),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('•  ', style: TextStyle(fontSize: 13, color: color)),
                Expanded(
                  child: Text(
                    item,
                    style: TextStyle(fontSize: 13, height: 1.35, color: color),
                  ),
                ),
              ],
            ),
          ),
      ],
    );

    return Column(
      key: const Key('aboutHowToOwner'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var i = 0; i < _ownerSteps.length; i++)
              Expanded(
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => onStep(i),
                  child: Column(
                    children: [
                      Container(
                        width: 28,
                        height: 28,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: i == step
                              ? AppColors.emerald600
                              : i < step
                              ? AppColors.emerald100
                              : AppColors.neutral100,
                          boxShadow: i == step
                              ? const [
                                  BoxShadow(
                                    color: Color(0x2E10B981),
                                    spreadRadius: 4,
                                  ),
                                ]
                              : null,
                        ),
                        child: Text(
                          '${i + 1}',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            color: i == step
                                ? AppColors.white
                                : i < step
                                ? AppColors.emerald700
                                : AppColors.neutral600,
                          ),
                        ),
                      ),
                      const SizedBox(height: 6),
                      _StepName(
                        context.t('aboutStep${i + 1}Short'),
                        style: TextStyle(
                          fontSize: 10.5,
                          height: 1.2,
                          fontWeight: i == step
                              ? FontWeight.w700
                              : FontWeight.w500,
                          color: i == step
                              ? AppColors.neutral900
                              : AppColors.neutral600,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.neutral200),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    context.t('aboutStep${n}Title'),
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: first.$1,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      context.t('aboutStep${n}When'),
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: first.$2,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  const LucideIcon(
                    Lucide.user,
                    size: 13,
                    color: AppColors.neutral600,
                  ),
                  const SizedBox(width: 6),
                  Flexible(
                    child: Text(
                      context.t('aboutYouDo').toUpperCase(),
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.6,
                        color: AppColors.neutral600,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              bullets(list('aboutStep${n}You'), AppColors.neutral800),
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
                decoration: BoxDecoration(
                  color: AppColors.emerald50,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const LucideIcon(
                          Lucide.zap,
                          size: 13,
                          color: AppColors.emerald700,
                        ),
                        const SizedBox(width: 6),
                        Flexible(
                          child: Text(
                            context.t('aboutAutomatic').toUpperCase(),
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 0.6,
                              color: AppColors.emerald700,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    bullets(list('aboutStep${n}Auto'), AppColors.emerald900),
                  ],
                ),
              ),
              const SizedBox(height: 10),
              const Divider(height: 1, color: AppColors.neutral200),
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    context.t('aboutSowIn'),
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral600,
                    ),
                  ),
                  for (var i = 0; i < stages.length; i++) ...[
                    if (i > 0)
                      const Text(
                        '→',
                        style: TextStyle(color: AppColors.neutral400),
                      ),
                    pill(stages[i]),
                  ],
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        _Strip(
          icon: healthGlyph,
          title: context.t('aboutStripHealthTitle'),
          text: context.t('aboutStripHealth'),
        ),
        const SizedBox(height: 4),
        _Strip(
          icon: Lucide.syringe,
          title: context.t('aboutStripCareTitle'),
          text: context.t('aboutStripCare'),
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            TextButton(
              onPressed: step == 0 ? null : () => onStep(step - 1),
              style: TextButton.styleFrom(
                backgroundColor: AppColors.neutral100,
                foregroundColor: AppColors.neutral800,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
              ),
              child: Text('← ${context.t('aboutBack')}'),
            ),
            Expanded(
              child: Text(
                context.t('aboutStepOf', {'n': n, 'total': _ownerSteps.length}),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.neutral600,
                ),
              ),
            ),
            TextButton(
              key: const Key('aboutHowToNext'),
              onPressed: last ? onDone : () => onStep(step + 1),
              style: TextButton.styleFrom(
                backgroundColor: AppColors.emerald600,
                foregroundColor: AppColors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
              ),
              child: Text(
                '${context.t(last ? 'aboutGetStarted' : 'aboutNext')} →',
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _Strip extends StatelessWidget {
  const _Strip({required this.icon, required this.title, required this.text});

  final LucideGlyph icon;
  final String title;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisAlignment: MainAxisAlignment.center,
    children: [
      LucideIcon(icon, size: 14, color: AppColors.emerald600),
      const SizedBox(width: 6),
      Flexible(
        child: Text.rich(
          TextSpan(
            children: [
              TextSpan(
                text: '$title ',
                style: const TextStyle(
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral800,
                ),
              ),
              TextSpan(text: text),
            ],
          ),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
        ),
      ),
    ],
  );
}

/// Caretakers react to what comes up — no ordered steps: "First: join",
/// then "when this happens → you do this", each Always or If given.
class _CaretakerHowTo extends StatelessWidget {
  const _CaretakerHowTo();

  @override
  Widget build(BuildContext context) {
    Widget row(Widget icon, String when, String doThis, bool always) =>
        Container(
          decoration: const BoxDecoration(
            border: Border(top: BorderSide(color: AppColors.neutral100)),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          child: Row(
            children: [
              _IconTile(child: icon),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      when,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    Text(
                      doThis,
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: AppColors.neutral600,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              AccessTag(always: always, who: true),
            ],
          ),
        );

    return Column(
      key: const Key('aboutHowToCaretaker'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(
            color: AppColors.emerald50,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.emerald200),
          ),
          child: Row(
            children: [
              Container(
                width: 32,
                height: 32,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(9),
                ),
                child: const LucideIcon(
                  Lucide.userCheck,
                  size: 17,
                  color: AppColors.emerald600,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t('aboutCtJoinTitle'),
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.emerald800,
                      ),
                    ),
                    Text(
                      context.t('aboutCtJoinDesc'),
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: AppColors.emerald700,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Container(
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.neutral200),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                color: AppColors.neutral50,
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 9,
                ),
                child: Text(
                  context.t('aboutCtWhenHeader').toUpperCase(),
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.6,
                    color: AppColors.neutral600,
                  ),
                ),
              ),
              row(
                _icon(Lucide.clipboardCheck),
                context.t('aboutCtHeatWhen'),
                context.t('aboutCtHeatDo'),
                true,
              ),
              row(
                _icon(healthGlyph),
                context.t('aboutCtHealthWhen'),
                context.t('aboutCtHealthDo'),
                true,
              ),
              row(
                _icon(Lucide.syringe),
                context.t('aboutCtCareWhen'),
                context.t('aboutCtCareDo'),
                false,
              ),
              row(
                _icon(pigGlyph(PigIconKind.sowWithPiglet)),
                context.t('aboutCtFarrowWhen'),
                context.t('aboutCtFarrowDo'),
                false,
              ),
              row(
                _icon(Lucide.hand),
                context.t('aboutCtWeanWhen'),
                context.t('aboutCtWeanDo'),
                false,
              ),
              row(
                _icon(Lucide.squareCheckBig),
                context.t('aboutCtTaskWhen'),
                context.t('aboutCtTaskDo'),
                false,
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const LucideIcon(
              Lucide.bell,
              size: 14,
              color: AppColors.emerald600,
            ),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                context.t('aboutCtBell'),
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.neutral600,
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
