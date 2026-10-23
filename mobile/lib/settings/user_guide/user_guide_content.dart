/// The User Guide (Settings → Help & Support → User Guide): the Owner's and
/// the Caretaker's, in English and Tagalog. Plain words, one action per
/// step. `{key}` is a translation key: it shows the app's own button or page
/// name in the chosen language (bold), so the guide always matches the screen.
library;

class GuideKind {
  const GuideKind(this.what, this.where, this.how);
  final String what;
  final String where;
  final String how;
}

class GuideTopic {
  const GuideTopic({
    required this.title,
    required this.steps,
    required this.tip,
    this.kindsTitle,
    this.kinds = const [],
  });

  final String title;
  final List<String> steps;
  final String tip;
  final String? kindsTitle;
  final List<GuideKind> kinds;
}

/// The guide for this person: [caretaker] or Owner, in [language].
List<GuideTopic> userGuideFor({required bool caretaker, required String language}) {
  final tl = language == 'tl';
  if (caretaker) return tl ? _caretakerTl : _caretakerEn;
  return tl ? _ownerTl : _ownerEn;
}

const _ownerEn = [
  GuideTopic(title: 'Getting started', steps: [
    'Tap {authCreateAnAccount} and choose Owner. Type your name, farm name, email and password. You can also use the website — it shows the same farm.',
    'Add your sows and boars (see topic 2).',
    'Invite the people who help you on the farm (see topic 10). You can skip this.',
    'Your home page is {navHome}. Tap the menu at the top left to go to other pages.',
  ], tip: 'Have more than one farm? Go to {navSettings}, then {farmManagementTitle}.'),
  GuideTopic(title: 'Sows and boars', steps: [
    'Go to {navSowBoarManagement}. Tap {registerSow}.',
    'Choose how you know her: ear tag, ear notch, or name/looks.',
    'Type her Sow ID and choose her breed. Pen, weight and notes are optional.',
    'Add boars the same way with {registerBoar}.',
  ], tip: 'A sow was sold or died? Open her and tap {archive}. Her records stay. Use {deleteSowMenuItem} only if you added her by mistake.'),
  GuideTopic(title: 'Breeding', steps: [
    'Go to {navHome}. Tap {newBreeding}.',
    'Choose the sow, the boar and the date she was bred.',
    'The app shows the day she should give birth (114 days later).',
    'She moves to the {awaitingCheckGroup} tab until you confirm her pregnancy (topic 4).',
  ], tip: 'A sow with piglets can be bred again only after the piglets are weaned.'),
  GuideTopic(title: 'Heat checks and pregnancy', steps: [
    'Go to {navHome} and open the {awaitingCheckGroup} tab. On her card, choose who will check her for heat: you, or tap {heatWhoChoose}.',
    'From Day 18, tap {recordHeatCheck}. Say if she is in heat and how you checked.',
    'Check her again on Day 38 to 45 to be more sure.',
    'Then decide: tap {confirmPregnant}, or {notPregnantButton}. Not pregnant moves her to {needsRebreedingGroup}, where you tap {rebreedSow}.',
  ], tip: 'Your helpers can record heat checks. Only you can confirm the pregnancy.'),
  GuideTopic(title: 'Giving birth and weaning', steps: [
    'Before her due date, her card shows two jobs: clean the farrowing pen and move her there. Tap {penCleanMark} and {penTransferMarkMoved} when done.',
    'After she gives birth, tap {farrowed} on her card. Type the total born, born alive, stillborn and mummified.',
    'She moves to the {afterFarrowingPhase} tab. Weaning is planned 30 days after birth, and her card counts the days.',
    'When the piglets are weaned, tap {recordWeaningButton}. Pick the real day. Earlier is OK.',
  ], tip: 'Going to be away? On her card, use {farrowingWhoTitle} and pick a helper.'),
  GuideTopic(title: 'Health checks', steps: [
    'Go to {healthPageTitle}. Find the sow. Tap {startAssessment} (or {reassess} if she was checked before).',
    'Answer all 6 questions. Add up to 5 photos if they help. Tap {submitAssessment}.',
    'The app shows the risk: {riskLow}, {riskMedium} or {riskHigh}. If it is {riskMedium} or {riskHigh}, everyone gets a message right away.',
    'Write what you did for her in {actionTaken}.',
  ], tip: 'Tap {planCheckButton} to set her next check, for you or a helper. Helpers can also do a check any time.'),
  GuideTopic(title: 'Vaccines and care', steps: [
    'Go to {navCare}. Select the sow. Planning opens after you confirm her pregnancy.',
    'Tap {vaxApplyAll} to add the care the app suggests, or add your own.',
    'Want a helper to do it? Tap {vaxAssignToCaretaker}.',
    'On its day, tap {markDone}. Gave medicine that was not planned, like to a sick sow? Use {careRecordGivenButton}.',
  ], tip: 'Cleaning the farrowing pen, moving her there and weaning are planned for you.'),
  GuideTopic(title: 'Tasks', steps: [
    'Go to {navTasks}. Tap {newTask}. Type what to do, for example “Weigh Sow 12”, and choose who will do it: you or a helper.',
    'Pick the sow if the task is for one (optional). Pick the date. The time and a note are optional. Then tap {createTask}.',
    'Use the tabs to find work: {filterAll}, {filterDueToday}, {filterMissing}, {filterUpcoming} and {filterCompleted}.',
    'When the work is done, tap {markDone}. A task not done by its time moves to {filterMissing}.',
  ], kindsTitle: 'These tasks are made on their own page:', kinds: [
    GuideKind('Vaccine, medicine or practice', '{navCare}', 'On the plan, tap {vaxAssignToCaretaker}. If you keep it, it is your task.'),
    GuideKind('Health check', '{healthPageTitle}', 'Tap {planCheckButton}. Pick the date, time and who will do it.'),
    GuideKind('Heat check', '{navHome} → {awaitingCheckGroup}', 'On her card, tap {heatWhoChoose}. If you keep it, it is your task.'),
    GuideKind('Farrowing', '{navHome}', 'On her card, use {farrowingWhoTitle}.'),
  ], tip: 'Vaccines, health checks and heat checks also show on {navTasks}, so all your work is in one list. The blue box at the top of {newTask} links to these pages.'),
  GuideTopic(title: 'Calendar', steps: [
    'Go to {navCalendar}. Each day shows the births, heat checks, care and tasks due that day.',
    'Tap a day to see only that day’s work.',
    'Tap any item to see its details. You can mark it done there, or open its page.',
    'To see less, use {calShowWorkFor} ({calWhoAll}, {calWhoMine} or {calWhoCaretakers}) and {calFilterKind}.',
  ], tip: 'A birth date marked “if pregnant” is not sure yet. It counts only after you confirm her pregnancy.'),
  GuideTopic(title: 'Helpers (caretakers)', steps: [
    'Go to {navCaretaker}. Tap {inviteCaretaker}. Type their email and send the invitation.',
    'They install the app, sign up as a Caretaker with that same email, and accept your invitation.',
    'Give them work: a task ({assignTo}), care ({vaxAssignToCaretaker}), a heat check ({heatWhoChoose}) or a farrowing ({farrowingWhoTitle}).',
    'All helpers can do heat checks and health checks. Other work goes only to the person you choose.',
  ], tip: 'A helper wants to leave? Their request shows on the {navCaretaker} page. Tap {approveButton} or {declineButton}.'),
  GuideTopic(title: 'Notifications', steps: [
    'Tap the bell to see new messages.',
    'Go to {navSettings}, then {notificationSettingsRowLabel}. Turn on the reminders you want.',
    'Choose when they come: days before farrowing, the time for heat checks, and how early for tasks. Tap {saveSettingsButton}.',
    'Reminders come on time, even at night and without internet.',
  ], tip: 'Open the app at least once a week, so it can set up your reminders.'),
  GuideTopic(title: 'Your account', steps: [
    'Go to {navSettings}, then {accountSettingsRowLabel}. Change your name, email, phone or recovery email. Tap {saveChanges}.',
    'To change your email, type your current password. Then open the link we send to the new email.',
    'Tap {changePassword} to change it. Forgot it? Tap {authForgotPassword} on the login screen. Choose English or Tagalog in {languageSettings}.',
    '{daDeleteAccount} is in the {dangerZoneTitle}. It deletes your farms forever.',
  ], tip: 'Add a recovery email. It helps us know it is really you if you get locked out.'),
];

const _ownerTl = [
  GuideTopic(title: 'Pagsisimula', steps: [
    'I-tap ang {authCreateAnAccount} at piliin ang May-ari. I-type ang iyong pangalan, pangalan ng farm, email at password. Puwede mo ring gamitin ang website — pareho ang farm na makikita mo.',
    'Idagdag ang iyong mga inahin at barako (tingnan ang paksa 2).',
    'Imbitahan ang mga tumutulong sa iyong farm (tingnan ang paksa 10). Puwede itong laktawan.',
    'Ang home page mo ay {navHome}. I-tap ang menu sa kaliwang itaas para pumunta sa ibang pahina.',
  ], tip: 'Higit sa isa ang farm mo? Pumunta sa {navSettings}, tapos {farmManagementTitle}.'),
  GuideTopic(title: 'Mga inahin at barako', steps: [
    'Pumunta sa {navSowBoarManagement}. I-tap ang {registerSow}.',
    'Piliin kung paano mo siya nakikilala: ear tag, ear notch, o pangalan/itsura.',
    'I-type ang Sow ID niya at piliin ang breed. Opsyonal ang pen, timbang at tala.',
    'Idagdag ang mga barako sa parehong paraan gamit ang {registerBoar}.',
  ], tip: 'Naibenta o namatay ang inahin? Buksan siya at i-tap ang {archive}. Mananatili ang mga record niya. Gamitin lang ang {deleteSowMenuItem} kung nagkamali ka ng pagdagdag.'),
  GuideTopic(title: 'Pagpapakasta', steps: [
    'Pumunta sa {navHome}. I-tap ang {newBreeding}.',
    'Piliin ang inahin, ang barako at ang petsa ng pagpapakasta.',
    'Ipapakita ng app ang araw ng kanyang panganganak (114 araw pagkatapos).',
    'Mapupunta siya sa tab na {awaitingCheckGroup} hanggang makumpirma mo ang pagbubuntis (paksa 4).',
  ], tip: 'Ang inahing may biik ay puwedeng pakastahin ulit pagkatapos lang mawalay ang mga biik.'),
  GuideTopic(title: 'Heat check at pagbubuntis', steps: [
    'Pumunta sa {navHome} at buksan ang tab na {awaitingCheckGroup}. Sa card niya, piliin kung sino ang magche-check: ikaw, o i-tap ang {heatWhoChoose}.',
    'Mula Day 18, i-tap ang {recordHeatCheck}. Sabihin kung naglalandi siya at kung paano mo siya tiningnan.',
    'Tingnan siya ulit sa Day 38 hanggang 45 para mas sigurado.',
    'Saka magdesisyon: i-tap ang {confirmPregnant}, o {notPregnantButton}. Kapag hindi buntis, mapupunta siya sa {needsRebreedingGroup}, kung saan i-tap mo ang {rebreedSow}.',
  ], tip: 'Puwedeng magtala ng heat check ang mga katulong mo. Ikaw lang ang makakapagkumpirma ng pagbubuntis.'),
  GuideTopic(title: 'Panganganak at pagwalay', steps: [
    'Bago ang takdang araw, may dalawang gawain sa card niya: linisin ang farrowing pen at ilipat siya roon. I-tap ang {penCleanMark} at {penTransferMarkMoved} kapag tapos na.',
    'Pagkapanganak niya, i-tap ang {farrowed} sa card niya. I-type ang kabuuang ipinanganak, buhay, patay at mummified.',
    'Mapupunta siya sa tab na {afterFarrowingPhase}. Ang pagwalay ay 30 araw pagkapanganak, at binibilang ng card niya ang mga araw.',
    'Kapag naiwalay na ang mga biik, i-tap ang {recordWeaningButton}. Piliin ang totoong araw. Puwede ang mas maaga.',
  ], tip: 'Aalis ka sa araw ng panganganak? Sa card niya, gamitin ang {farrowingWhoTitle} at pumili ng katulong.'),
  GuideTopic(title: 'Health check', steps: [
    'Pumunta sa {healthPageTitle}. Hanapin ang inahin. I-tap ang {startAssessment} (o {reassess} kung natingnan na siya dati).',
    'Sagutin ang lahat ng 6 na tanong. Magdagdag ng hanggang 5 litrato kung makakatulong. I-tap ang {submitAssessment}.',
    'Ipapakita ng app ang panganib: {riskLow}, {riskMedium} o {riskHigh}. Kapag {riskMedium} o {riskHigh}, makakatanggap agad ng mensahe ang lahat.',
    'Isulat ang ginawa mo para sa kanya sa {actionTaken}.',
  ], tip: 'I-tap ang {planCheckButton} para itakda ang susunod niyang check, para sa iyo o sa katulong. Puwede ring mag-check ang mga katulong anumang oras.'),
  GuideTopic(title: 'Bakuna at pag-aalaga', steps: [
    'Pumunta sa {navCare}. Piliin ang inahin. Bubukas ang pagpaplano pagkatapos mong kumpirmahin ang pagbubuntis niya.',
    'I-tap ang {vaxApplyAll} para idagdag ang mungkahi ng app, o magdagdag ng sarili mo.',
    'Gusto mong katulong ang gumawa? I-tap ang {vaxAssignToCaretaker}.',
    'Sa araw nito, i-tap ang {markDone}. Nagbigay ng gamot na hindi nakaplano, gaya sa may sakit na inahin? Gamitin ang {careRecordGivenButton}.',
  ], tip: 'Nakaplano na para sa iyo ang paglinis ng farrowing pen, paglipat sa kanya roon, at pagwalay.'),
  GuideTopic(title: 'Mga gawain', steps: [
    'Pumunta sa {navTasks}. I-tap ang {newTask}. I-type ang gagawin, halimbawa “Timbangin si Sow 12”, at piliin kung sino ang gagawa: ikaw o katulong.',
    'Piliin ang inahin kung para sa isa ang gawain (opsyonal). Piliin ang petsa. Opsyonal ang oras at tala. Saka i-tap ang {createTask}.',
    'Gamitin ang mga tab para hanapin ang gawain: {filterAll}, {filterDueToday}, {filterMissing}, {filterUpcoming} at {filterCompleted}.',
    'Kapag tapos na, i-tap ang {markDone}. Ang gawaing hindi natapos sa oras nito ay mapupunta sa {filterMissing}.',
  ], kindsTitle: 'Ang mga gawaing ito ay ginagawa sa sarili nilang pahina:', kinds: [
    GuideKind('Bakuna, gamot o kasanayan', '{navCare}', 'Sa plano, i-tap ang {vaxAssignToCaretaker}. Kung itatabi mo, ikaw ang gagawa.'),
    GuideKind('Health check', '{healthPageTitle}', 'I-tap ang {planCheckButton}. Piliin ang petsa, oras at kung sino ang gagawa.'),
    GuideKind('Heat check', '{navHome} → {awaitingCheckGroup}', 'Sa card niya, i-tap ang {heatWhoChoose}. Kung itatabi mo, ikaw ang gagawa.'),
    GuideKind('Panganganak', '{navHome}', 'Sa card niya, gamitin ang {farrowingWhoTitle}.'),
  ], tip: 'Lumalabas din sa {navTasks} ang bakuna, health check at heat check, kaya nasa iisang listahan ang lahat ng gawain mo. Ang asul na kahon sa itaas ng {newTask} ay may link sa mga pahinang ito.'),
  GuideTopic(title: 'Kalendaryo', steps: [
    'Pumunta sa {navCalendar}. Ipinapakita ng bawat araw ang panganganak, heat check, pag-aalaga at gawain sa araw na iyon.',
    'I-tap ang isang araw para makita lang ang gawain sa araw na iyon.',
    'I-tap ang anumang item para makita ang detalye. Puwede mo itong markahang tapos doon, o buksan ang pahina nito.',
    'Para mas kaunti ang makita, gamitin ang {calShowWorkFor} ({calWhoAll}, {calWhoMine} o {calWhoCaretakers}) at {calFilterKind}.',
  ], tip: 'Ang petsa ng panganganak na may “kung buntis” ay hindi pa sigurado. Mabibilang lang ito kapag nakumpirma mo na ang pagbubuntis.'),
  GuideTopic(title: 'Mga katulong (caretaker)', steps: [
    'Pumunta sa {navCaretaker}. I-tap ang {inviteCaretaker}. I-type ang email nila at ipadala ang imbitasyon.',
    'I-install nila ang app, mag-sign up bilang Caretaker gamit ang parehong email, at tanggapin ang imbitasyon mo.',
    'Bigyan sila ng gawain: isang task ({assignTo}), pag-aalaga ({vaxAssignToCaretaker}), heat check ({heatWhoChoose}) o panganganak ({farrowingWhoTitle}).',
    'Puwedeng gumawa ng heat check at health check ang lahat ng katulong. Ang ibang gawain ay sa taong pinili mo lang.',
  ], tip: 'Gustong umalis ng katulong? Lalabas ang hiling niya sa pahinang {navCaretaker}. I-tap ang {approveButton} o {declineButton}.'),
  GuideTopic(title: 'Mga notipikasyon', steps: [
    'I-tap ang kampana para makita ang mga bagong mensahe.',
    'Pumunta sa {navSettings}, tapos {notificationSettingsRowLabel}. I-on ang mga paalalang gusto mo.',
    'Piliin kung kailan darating: ilang araw bago manganak, oras ng heat check, at gaano kaaga para sa gawain. I-tap ang {saveSettingsButton}.',
    'Darating ang paalala sa oras nito, kahit gabi at kahit walang internet.',
  ], tip: 'Buksan ang app kahit isang beses kada linggo, para maihanda nito ang iyong mga paalala.'),
  GuideTopic(title: 'Ang iyong account', steps: [
    'Pumunta sa {navSettings}, tapos {accountSettingsRowLabel}. Palitan ang pangalan, email, phone o recovery email. I-tap ang {saveChanges}.',
    'Para palitan ang email, i-type ang kasalukuyang password. Saka buksan ang link na ipapadala namin sa bagong email.',
    'I-tap ang {changePassword} para palitan ito. Nakalimutan? I-tap ang {authForgotPassword} sa login screen. Piliin ang English o Tagalog sa {languageSettings}.',
    'Ang {daDeleteAccount} ay nasa {dangerZoneTitle}. Buburahin nito ang iyong mga farm habambuhay.',
  ], tip: 'Magdagdag ng recovery email. Makakatulong ito para malaman naming ikaw talaga kung ma-lock out ka.'),
];

const _caretakerEn = [
  GuideTopic(title: 'Joining a farm', steps: [
    'Install Sow2Track on your Android phone. Tap {authCreateAnAccount} and choose {authRoleCaretaker}.',
    'Use the email your farm owner invited.',
    'Tap {viewInvitationButton}. Then tap {acceptInvitationButton}.',
  ], tip: 'No invite? Ask the owner to invite the same email you used to sign up.'),
  GuideTopic(title: 'Finding your way', steps: [
    'Tap the menu at the top left to go to other pages.',
    '{navHome} has 4 tabs: {inGestation}, {awaitingCheckGroup}, {needsRebreedingGroup} and {afterFarrowingPhase}.',
    '{navSowManagement} shows every sow on the farm.',
  ], tip: 'You can look at every sow. You can do only the work given to you, plus heat and health checks.'),
  GuideTopic(title: 'Tasks', steps: [
    'Open {navTasks} to see the work the owner gave you.',
    'When you finish, tick the box to mark it done. You can write a short note for the owner.',
    'You can make your own tasks too: tap {newTask}. Type what to do, pick the date, and tap {createTask}.',
  ], kindsTitle: 'Work the owner can give you:', kinds: [
    GuideKind('Farm task', '{navTasks}', 'Tick the box when done.'),
    GuideKind('Heat check', '{navTasks}', 'Tap {doHeatCheckButton}.'),
    GuideKind('Health check', '{navTasks}', 'Tap {doAssessmentButton}.'),
    GuideKind('Vaccine, medicine or practice', '{navCare}', 'On its day, tap {markDone}.'),
    GuideKind('Farrowing', '{navHome}', 'After she gives birth, tap {farrowed} on her card.'),
  ], tip: 'A task not done by its time shows as {filterMissing}. You also get an overdue reminder 1 hour later.'),
  GuideTopic(title: 'Calendar', steps: [
    'Go to {navCalendar} to see the farm work by date: births, heat checks, care and tasks.',
    'Tap a day to see that day’s work.',
    'Tap any item to see its details. If it was given to you, you can do it from there.',
  ], tip: 'A birth date marked “if pregnant” is not sure yet. The owner still has to confirm her pregnancy.'),
  GuideTopic(title: 'Heat checks', steps: [
    'Anyone can do a heat check, starting Day 18 after breeding.',
    'Go to {navHome} and open the {awaitingCheckGroup} tab. Find the sow.',
    'Tap {recordHeatCheck}. Say if she is in heat and how you checked.',
  ], tip: 'The owner decides if she is pregnant. A sow in {needsRebreedingGroup}? Watch her for heat and tell the owner.'),
  GuideTopic(title: 'Health checks', steps: [
    'Anyone can do a health check, any time.',
    'Go to {healthPageTitle}. Find the sow. Tap {startAssessment} (or {reassess} if she was checked before).',
    'Answer all 6 questions. Add photos if they help. Tap {submitAssessment}.',
  ], tip: 'If the risk is {riskMedium} or {riskHigh}, the owner gets a message right away. Write what you did for her.'),
  GuideTopic(title: 'Giving birth and care', steps: [
    'You can do these only if the owner gave them to you.',
    'Giving birth: tap {farrowed} on her card. Type the total born, born alive, stillborn and mummified.',
    'Care: go to {navCare}. On its day, tap {markDone}. Gave medicine on your own, like to a sick sow? Use {careRecordGivenButton}.',
  ], tip: 'The owner records the weaning. Don’t see a button? The job was not given to you.'),
  GuideTopic(title: 'Reminders', steps: [
    'Reminders come on time, even at night and without internet.',
    'Go to {navSettings}, then {notificationSettingsRowLabel}, to choose your reminders.',
    'Open the app at least once a week, so it can set up your reminders.',
  ], tip: 'If the phone asks about “Alarms & reminders”, tap Allow.'),
  GuideTopic(title: 'Leaving or your account', steps: [
    'Want to leave the farm? Go to {navSettings}. Tap {requestToLeaveFarmButton}. The owner must approve it.',
    'You can change your password ({changePassword}) and language ({languageSettings}) in {navSettings}.',
    '{daDeleteAccount} is in the {dangerZoneTitle}. Your past work stays with the farm.',
  ], tip: 'Forgot your password? Tap {authForgotPassword} on the login screen, or ask the owner.'),
];

const _caretakerTl = [
  GuideTopic(title: 'Pagsali sa farm', steps: [
    'I-install ang Sow2Track sa iyong Android phone. I-tap ang {authCreateAnAccount} at piliin ang {authRoleCaretaker}.',
    'Gamitin ang email na inimbitahan ng may-ari ng farm.',
    'I-tap ang {viewInvitationButton}. Saka i-tap ang {acceptInvitationButton}.',
  ], tip: 'Walang imbitasyon? Hilingin sa may-ari na imbitahan ang parehong email na ginamit mo sa pag-sign up.'),
  GuideTopic(title: 'Paghanap ng daan', steps: [
    'I-tap ang menu sa kaliwang itaas para pumunta sa ibang pahina.',
    'May 4 na tab ang {navHome}: {inGestation}, {awaitingCheckGroup}, {needsRebreedingGroup} at {afterFarrowingPhase}.',
    'Ipinapakita ng {navSowManagement} ang lahat ng inahin sa farm.',
  ], tip: 'Makikita mo ang lahat ng inahin. Ang magagawa mo lang ay ang gawaing ibinigay sa iyo, kasama ang heat at health check.'),
  GuideTopic(title: 'Mga gawain', steps: [
    'Buksan ang {navTasks} para makita ang gawaing ibinigay ng may-ari.',
    'Kapag tapos ka na, lagyan ng tsek ang kahon. Puwede kang magsulat ng maikling tala para sa may-ari.',
    'Puwede ka ring gumawa ng sarili mong gawain: i-tap ang {newTask}. I-type ang gagawin, piliin ang petsa, at i-tap ang {createTask}.',
  ], kindsTitle: 'Mga gawaing puwedeng ibigay ng may-ari:', kinds: [
    GuideKind('Gawain sa farm', '{navTasks}', 'Lagyan ng tsek ang kahon kapag tapos na.'),
    GuideKind('Heat check', '{navTasks}', 'I-tap ang {doHeatCheckButton}.'),
    GuideKind('Health check', '{navTasks}', 'I-tap ang {doAssessmentButton}.'),
    GuideKind('Bakuna, gamot o kasanayan', '{navCare}', 'Sa araw nito, i-tap ang {markDone}.'),
    GuideKind('Panganganak', '{navHome}', 'Pagkapanganak niya, i-tap ang {farrowed} sa card niya.'),
  ], tip: 'Ang gawaing hindi natapos sa oras nito ay lalabas sa {filterMissing}. May paalalang overdue ka rin pagkalipas ng 1 oras.'),
  GuideTopic(title: 'Kalendaryo', steps: [
    'Pumunta sa {navCalendar} para makita ang gawain sa farm ayon sa petsa: panganganak, heat check, pag-aalaga at gawain.',
    'I-tap ang isang araw para makita ang gawain sa araw na iyon.',
    'I-tap ang anumang item para makita ang detalye. Kung ibinigay ito sa iyo, magagawa mo ito mula roon.',
  ], tip: 'Ang petsa ng panganganak na may “kung buntis” ay hindi pa sigurado. Kailangan pa itong kumpirmahin ng may-ari.'),
  GuideTopic(title: 'Heat check', steps: [
    'Kahit sino ay puwedeng mag-heat check, simula Day 18 pagkatapos pakastahin.',
    'Pumunta sa {navHome} at buksan ang tab na {awaitingCheckGroup}. Hanapin ang inahin.',
    'I-tap ang {recordHeatCheck}. Sabihin kung naglalandi siya at kung paano mo siya tiningnan.',
  ], tip: 'Ang may-ari ang magdedesisyon kung buntis siya. May inahin sa {needsRebreedingGroup}? Bantayan kung naglalandi at sabihin sa may-ari.'),
  GuideTopic(title: 'Health check', steps: [
    'Kahit sino ay puwedeng mag-health check, anumang oras.',
    'Pumunta sa {healthPageTitle}. Hanapin ang inahin. I-tap ang {startAssessment} (o {reassess} kung natingnan na siya dati).',
    'Sagutin ang lahat ng 6 na tanong. Magdagdag ng litrato kung makakatulong. I-tap ang {submitAssessment}.',
  ], tip: 'Kapag {riskMedium} o {riskHigh} ang panganib, makakatanggap agad ng mensahe ang may-ari. Isulat ang ginawa mo para sa kanya.'),
  GuideTopic(title: 'Panganganak at pag-aalaga', steps: [
    'Magagawa mo lang ito kung ibinigay ito sa iyo ng may-ari.',
    'Panganganak: i-tap ang {farrowed} sa card niya. I-type ang kabuuang ipinanganak, buhay, patay at mummified.',
    'Pag-aalaga: pumunta sa {navCare}. Sa araw nito, i-tap ang {markDone}. Nagbigay ka ng gamot nang kusa, gaya sa may sakit na inahin? Gamitin ang {careRecordGivenButton}.',
  ], tip: 'Ang may-ari ang nagtatala ng pagwalay. Walang button? Hindi sa iyo ibinigay ang gawain.'),
  GuideTopic(title: 'Mga paalala', steps: [
    'Darating ang paalala sa oras nito, kahit gabi at kahit walang internet.',
    'Pumunta sa {navSettings}, tapos {notificationSettingsRowLabel}, para piliin ang iyong mga paalala.',
    'Buksan ang app kahit isang beses kada linggo, para maihanda nito ang iyong mga paalala.',
  ], tip: 'Kapag nagtanong ang phone tungkol sa “Alarms & reminders”, i-tap ang Allow.'),
  GuideTopic(title: 'Pag-alis o ang iyong account', steps: [
    'Gusto mong umalis sa farm? Pumunta sa {navSettings}. I-tap ang {requestToLeaveFarmButton}. Kailangan itong aprubahan ng may-ari.',
    'Mapapalitan mo ang password ({changePassword}) at wika ({languageSettings}) sa {navSettings}.',
    'Ang {daDeleteAccount} ay nasa {dangerZoneTitle}. Mananatili sa farm ang mga nagawa mo.',
  ], tip: 'Nakalimutan ang password? I-tap ang {authForgotPassword} sa login screen, o magtanong sa may-ari.'),
];
