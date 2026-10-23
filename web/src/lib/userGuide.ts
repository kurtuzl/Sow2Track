import type { Language } from './i18n/translations'

// The User Guide (Settings → Help & Support → User Guide), for farm Owners.
// Plain words, one action per step. `{key}` is a translation key: it shows
// the app's own button or page name in the chosen language (bold), so the
// guide always matches the screen.

export interface GuideKind {
  what: string
  where: string
  how: string
}

export interface GuideTopic {
  title: string
  intro: string
  steps: string[]
  tip: string
  kindsTitle?: string
  kinds?: GuideKind[]
}

const EN: GuideTopic[] = [
  {
    title: 'Getting started',
    intro: 'Set up your farm. It only takes a few minutes.',
    steps: [
      'Click {authCreateAnAccount}. Type your name, farm name, email and password. A phone number is optional.',
      'Add your sows and boars (see topic 2).',
      'Invite the people who help you on the farm (see topic 10). You can skip this.',
      'Open {navDashboard} to see what needs you today. Open {navAnalytics} to see how your sows are doing.',
    ],
    tip: 'Have more than one farm? Go to {navSettings}, then {farmManagementTitle}.',
  },
  {
    title: 'Sows and boars',
    intro: 'Add each sow and boar one time. The app keeps their records.',
    steps: [
      'Go to {navSowBoarManagement}. Click {registerSow}.',
      'Choose how you know her: ear tag, ear notch, or name/looks.',
      'Type her Sow ID and choose her breed. Pen, weight and notes are optional.',
      'Add boars the same way with {registerBoar}.',
    ],
    tip: 'A sow was sold or died? Open her and click {archive}. Her records stay. Use {deleteSowMenuItem} only if you added her by mistake.',
  },
  {
    title: 'Breeding',
    intro: 'Write down every breeding. The app then tracks her pregnancy.',
    steps: [
      'Go to {navHome}. Click {newBreeding}.',
      'Choose the sow, the boar and the date she was bred.',
      'The app shows the day she should give birth (114 days later).',
      'She moves to the {awaitingCheckGroup} tab until you confirm her pregnancy (topic 4).',
    ],
    tip: 'A sow with piglets can be bred again only after the piglets are weaned.',
  },
  {
    title: 'Heat checks and pregnancy',
    intro: 'If a sow is not pregnant, she usually shows heat again about 3 weeks after breeding.',
    steps: [
      'Go to {navHome} and open the {awaitingCheckGroup} tab. On her card, choose who will check her for heat: you, or click {heatWhoChoose}.',
      'From Day 18, click {recordHeatCheck}. Say if she is in heat and how you checked.',
      'Check her again on Day 38 to 45 to be more sure.',
      'Then decide: click {confirmPregnant}, or {notPregnantButton}. Not pregnant moves her to {needsRebreedingGroup}, where you click {rebreedSow}.',
    ],
    tip: 'Your helpers can record heat checks. Only you can confirm the pregnancy.',
  },
  {
    title: 'Giving birth and weaning',
    intro: 'Write down the piglets. Later, write down the weaning.',
    steps: [
      'Before her due date, her card shows two jobs: clean the farrowing pen and move her there. Click {penCleanMark} and {penTransferMarkMoved} when done.',
      'After she gives birth, click {farrowed} on her card. Type the total born, born alive, stillborn and mummified.',
      'She moves to the {afterFarrowingPhase} tab. Weaning is planned 30 days after birth, and her card counts the days.',
      'When the piglets are weaned, click {recordWeaningButton}. Pick the real day. Earlier is OK.',
    ],
    tip: 'Going to be away? On her card, use {farrowingWhoTitle} and pick a helper.',
  },
  {
    title: 'Health checks',
    intro: 'A short check to see if a sow is sick.',
    steps: [
      'Go to {navSowCondition}. Find the sow. Click {startAssessment} (or {reassess} if she was checked before).',
      'Answer all 6 questions. Add up to 5 photos if they help. Click {submitAssessment}.',
      'The app shows the risk: {riskLow}, {riskMedium} or {riskHigh}. If it is {riskMedium} or {riskHigh}, everyone gets a message right away.',
      'Write what you did for her in {actionTaken}.',
    ],
    tip: 'Click {planCheckButton} to set her next check, for you or a helper. Helpers can also do a check any time.',
  },
  {
    title: 'Vaccines and care',
    intro: 'Plan vaccines, medicine and other care for each sow.',
    steps: [
      'Go to {navCare}. Select the sow. Planning opens after you confirm her pregnancy.',
      'Click {vaxApplyAll} to add the care the app suggests, or add your own.',
      'Want a helper to do it? Click {vaxAssignToCaretaker}.',
      'On its day, click {markDone}. Gave medicine that was not planned, like to a sick sow? Use {careRecordGivenButton}.',
    ],
    tip: 'Cleaning the farrowing pen, moving her there and weaning are planned for you.',
  },
  {
    title: 'Tasks',
    intro: 'Your list of farm work: what to do, who does it, and when.',
    steps: [
      'Go to {navTasks}. Click {newTask}. Type what to do, for example “Weigh Sow 12”, and choose who will do it: you or a helper.',
      'Pick the sow if the task is for one (optional). Pick the date. The time and a note are optional. Then click {createTask}.',
      'Use the tabs to find work: {filterAllTasks}, {filterDueToday}, {filterMissing}, {filterUpcoming} and {filterCompleted}.',
      'When the work is done, click {markDone}. A task not done by its time moves to {filterMissing}.',
    ],
    kindsTitle: 'These tasks are made on their own page:',
    kinds: [
      { what: 'Vaccine, medicine or practice', where: '{navCare}', how: 'On the plan, click {vaxAssignToCaretaker}. If you keep it, it is your task.' },
      { what: 'Health check', where: '{navSowCondition}', how: 'Click {planCheckButton}. Pick the date, time and who will do it.' },
      { what: 'Heat check', where: '{navHome} → {awaitingCheckGroup}', how: 'On her card, click {heatWhoChoose}. If you keep it, it is your task.' },
      { what: 'Farrowing', where: '{navHome}', how: 'On her card, use {farrowingWhoTitle}.' },
    ],
    tip: 'Vaccines, health checks and heat checks also show on {navTasks}, so all your work is in one list. The blue box at the top of {newTask} links to these pages.',
  },
  {
    title: 'Calendar',
    intro: 'See all the farm work by date.',
    steps: [
      'Go to {navCalendar}. Each day shows the births, heat checks, care and tasks due that day.',
      'Click a day to see only that day’s work.',
      'Click any item to see its details. You can mark it done there, or open its page.',
      'To see less, use {calShowWorkFor} ({calWhoAll}, {calWhoMine} or {calWhoCaretakers}) and {calFilterKind}.',
    ],
    tip: 'A birth date marked “if pregnant” is not sure yet. It counts only after you confirm her pregnancy.',
  },
  {
    title: 'Helpers (caretakers)',
    intro: 'Caretakers are the people who help on your farm. They use the Android app.',
    steps: [
      'Go to {navCaretaker}. Click {inviteCaretaker}. Type their email and click {sendInvitation}.',
      'They install the app, sign up as a Caretaker with that same email, and accept your invitation.',
      'Give them work: a task ({assignTo}), care ({vaxAssignToCaretaker}), a heat check ({heatWhoChoose}) or a farrowing ({farrowingWhoTitle}).',
      'All helpers can do heat checks and health checks. Other work goes only to the person you choose.',
    ],
    tip: 'A helper wants to leave? Their request shows on the {navCaretaker} page. Click {approveButton} or {declineButton}.',
  },
  {
    title: 'Notifications',
    intro: 'The bell shows reminders and what your helpers did.',
    steps: [
      'Click the bell to see new messages.',
      'Go to {navSettings}, then {notificationSettingsRowLabel}. Turn on the reminders you want.',
      'Choose when they come: days before farrowing, the time for heat checks, and how early for tasks. Click {saveSettingsButton}.',
      'On the phone app, reminders come on time, even at night and without internet.',
    ],
    tip: 'Open the phone app at least once a week, so it can set up your reminders.',
  },
  {
    title: 'Your account',
    intro: 'Your login, language and safety.',
    steps: [
      'Go to {navSettings}, then {accountSettingsRowLabel}. Change your name, email, phone or recovery email. Click {saveChanges}.',
      'To change your email, type your current password. Then open the link we send to the new email.',
      'Click {changePassword} to change it. Forgot it? Click {authForgotPassword} on the login page. Choose English or Tagalog in {languageSettings}.',
      '{daDeleteAccount} is in the {dangerZoneTitle}. It deletes your farms forever.',
    ],
    tip: 'Add a recovery email. It helps us know it is really you if you get locked out.',
  },
]

const TL: GuideTopic[] = [
  {
    title: 'Pagsisimula',
    intro: 'I-set up ang iyong farm. Ilang minuto lang ito.',
    steps: [
      'I-click ang {authCreateAnAccount}. I-type ang iyong pangalan, pangalan ng farm, email at password. Opsyonal ang phone number.',
      'Idagdag ang iyong mga inahin at barako (tingnan ang paksa 2).',
      'Imbitahan ang mga tumutulong sa iyong farm (tingnan ang paksa 10). Puwede itong laktawan.',
      'Buksan ang {navDashboard} para makita ang kailangan mong gawin ngayon. Buksan ang {navAnalytics} para makita ang lagay ng iyong mga inahin.',
    ],
    tip: 'Higit sa isa ang farm mo? Pumunta sa {navSettings}, tapos {farmManagementTitle}.',
  },
  {
    title: 'Mga inahin at barako',
    intro: 'Idagdag ang bawat inahin at barako nang isang beses. Itatabi ng app ang kanilang mga record.',
    steps: [
      'Pumunta sa {navSowBoarManagement}. I-click ang {registerSow}.',
      'Piliin kung paano mo siya nakikilala: ear tag, ear notch, o pangalan/itsura.',
      'I-type ang Sow ID niya at piliin ang breed. Opsyonal ang pen, timbang at tala.',
      'Idagdag ang mga barako sa parehong paraan gamit ang {registerBoar}.',
    ],
    tip: 'Naibenta o namatay ang inahin? Buksan siya at i-click ang {archive}. Mananatili ang mga record niya. Gamitin lang ang {deleteSowMenuItem} kung nagkamali ka ng pagdagdag.',
  },
  {
    title: 'Pagpapakasta',
    intro: 'Itala ang bawat pagpapakasta. Susubaybayan ng app ang kanyang pagbubuntis.',
    steps: [
      'Pumunta sa {navHome}. I-click ang {newBreeding}.',
      'Piliin ang inahin, ang barako at ang petsa ng pagpapakasta.',
      'Ipapakita ng app ang araw ng kanyang panganganak (114 araw pagkatapos).',
      'Mapupunta siya sa tab na {awaitingCheckGroup} hanggang makumpirma mo ang pagbubuntis (paksa 4).',
    ],
    tip: 'Ang inahing may biik ay puwedeng pakastahin ulit pagkatapos lang mawalay ang mga biik.',
  },
  {
    title: 'Heat check at pagbubuntis',
    intro: 'Kung hindi buntis ang inahin, kadalasan ay naglalandi ulit siya mga 3 linggo pagkatapos pakastahin.',
    steps: [
      'Pumunta sa {navHome} at buksan ang tab na {awaitingCheckGroup}. Sa card niya, piliin kung sino ang magche-check: ikaw, o i-click ang {heatWhoChoose}.',
      'Mula Day 18, i-click ang {recordHeatCheck}. Sabihin kung naglalandi siya at kung paano mo siya tiningnan.',
      'Tingnan siya ulit sa Day 38 hanggang 45 para mas sigurado.',
      'Saka magdesisyon: i-click ang {confirmPregnant}, o {notPregnantButton}. Kapag hindi buntis, mapupunta siya sa {needsRebreedingGroup}, kung saan i-click mo ang {rebreedSow}.',
    ],
    tip: 'Puwedeng magtala ng heat check ang mga katulong mo. Ikaw lang ang makakapagkumpirma ng pagbubuntis.',
  },
  {
    title: 'Panganganak at pagwalay',
    intro: 'Itala ang mga biik. Pagkatapos, itala ang pagwalay.',
    steps: [
      'Bago ang takdang araw, may dalawang gawain sa card niya: linisin ang farrowing pen at ilipat siya roon. I-click ang {penCleanMark} at {penTransferMarkMoved} kapag tapos na.',
      'Pagkapanganak niya, i-click ang {farrowed} sa card niya. I-type ang kabuuang ipinanganak, buhay, patay at mummified.',
      'Mapupunta siya sa tab na {afterFarrowingPhase}. Ang pagwalay ay 30 araw pagkapanganak, at binibilang ng card niya ang mga araw.',
      'Kapag naiwalay na ang mga biik, i-click ang {recordWeaningButton}. Piliin ang totoong araw. Puwede ang mas maaga.',
    ],
    tip: 'Aalis ka sa araw ng panganganak? Sa card niya, gamitin ang {farrowingWhoTitle} at pumili ng katulong.',
  },
  {
    title: 'Health check',
    intro: 'Maikling pagsusuri para malaman kung may sakit ang inahin.',
    steps: [
      'Pumunta sa {navSowCondition}. Hanapin ang inahin. I-click ang {startAssessment} (o {reassess} kung natingnan na siya dati).',
      'Sagutin ang lahat ng 6 na tanong. Magdagdag ng hanggang 5 litrato kung makakatulong. I-click ang {submitAssessment}.',
      'Ipapakita ng app ang panganib: {riskLow}, {riskMedium} o {riskHigh}. Kapag {riskMedium} o {riskHigh}, makakatanggap agad ng mensahe ang lahat.',
      'Isulat ang ginawa mo para sa kanya sa {actionTaken}.',
    ],
    tip: 'I-click ang {planCheckButton} para itakda ang susunod niyang check, para sa iyo o sa katulong. Puwede ring mag-check ang mga katulong anumang oras.',
  },
  {
    title: 'Bakuna at pag-aalaga',
    intro: 'Planuhin ang bakuna, gamot at iba pang pag-aalaga sa bawat inahin.',
    steps: [
      'Pumunta sa {navCare}. Piliin ang inahin. Bubukas ang pagpaplano pagkatapos mong kumpirmahin ang pagbubuntis niya.',
      'I-click ang {vaxApplyAll} para idagdag ang mungkahi ng app, o magdagdag ng sarili mo.',
      'Gusto mong katulong ang gumawa? I-click ang {vaxAssignToCaretaker}.',
      'Sa araw nito, i-click ang {markDone}. Nagbigay ng gamot na hindi nakaplano, gaya sa may sakit na inahin? Gamitin ang {careRecordGivenButton}.',
    ],
    tip: 'Nakaplano na para sa iyo ang paglinis ng farrowing pen, paglipat sa kanya roon, at pagwalay.',
  },
  {
    title: 'Mga gawain',
    intro: 'Ang listahan ng gawain sa farm: ano ang gagawin, sino ang gagawa, at kailan.',
    steps: [
      'Pumunta sa {navTasks}. I-click ang {newTask}. I-type ang gagawin, halimbawa “Timbangin si Sow 12”, at piliin kung sino ang gagawa: ikaw o katulong.',
      'Piliin ang inahin kung para sa isa ang gawain (opsyonal). Piliin ang petsa. Opsyonal ang oras at tala. Saka i-click ang {createTask}.',
      'Gamitin ang mga tab para hanapin ang gawain: {filterAllTasks}, {filterDueToday}, {filterMissing}, {filterUpcoming} at {filterCompleted}.',
      'Kapag tapos na, i-click ang {markDone}. Ang gawaing hindi natapos sa oras nito ay mapupunta sa {filterMissing}.',
    ],
    kindsTitle: 'Ang mga gawaing ito ay ginagawa sa sarili nilang pahina:',
    kinds: [
      { what: 'Bakuna, gamot o kasanayan', where: '{navCare}', how: 'Sa plano, i-click ang {vaxAssignToCaretaker}. Kung itatabi mo, ikaw ang gagawa.' },
      { what: 'Health check', where: '{navSowCondition}', how: 'I-click ang {planCheckButton}. Piliin ang petsa, oras at kung sino ang gagawa.' },
      { what: 'Heat check', where: '{navHome} → {awaitingCheckGroup}', how: 'Sa card niya, i-click ang {heatWhoChoose}. Kung itatabi mo, ikaw ang gagawa.' },
      { what: 'Panganganak', where: '{navHome}', how: 'Sa card niya, gamitin ang {farrowingWhoTitle}.' },
    ],
    tip: 'Lumalabas din sa {navTasks} ang bakuna, health check at heat check, kaya nasa iisang listahan ang lahat ng gawain mo. Ang asul na kahon sa itaas ng {newTask} ay may link sa mga pahinang ito.',
  },
  {
    title: 'Kalendaryo',
    intro: 'Tingnan ang lahat ng gawain sa farm ayon sa petsa.',
    steps: [
      'Pumunta sa {navCalendar}. Ipinapakita ng bawat araw ang panganganak, heat check, pag-aalaga at gawain sa araw na iyon.',
      'I-click ang isang araw para makita lang ang gawain sa araw na iyon.',
      'I-click ang anumang item para makita ang detalye. Puwede mo itong markahang tapos doon, o buksan ang pahina nito.',
      'Para mas kaunti ang makita, gamitin ang {calShowWorkFor} ({calWhoAll}, {calWhoMine} o {calWhoCaretakers}) at {calFilterKind}.',
    ],
    tip: 'Ang petsa ng panganganak na may “kung buntis” ay hindi pa sigurado. Mabibilang lang ito kapag nakumpirma mo na ang pagbubuntis.',
  },
  {
    title: 'Mga katulong (caretaker)',
    intro: 'Ang mga caretaker ay ang mga tumutulong sa iyong farm. Gamit nila ang Android app.',
    steps: [
      'Pumunta sa {navCaretaker}. I-click ang {inviteCaretaker}. I-type ang email nila at i-click ang {sendInvitation}.',
      'I-install nila ang app, mag-sign up bilang Caretaker gamit ang parehong email, at tanggapin ang imbitasyon mo.',
      'Bigyan sila ng gawain: isang task ({assignTo}), pag-aalaga ({vaxAssignToCaretaker}), heat check ({heatWhoChoose}) o panganganak ({farrowingWhoTitle}).',
      'Puwedeng gumawa ng heat check at health check ang lahat ng katulong. Ang ibang gawain ay sa taong pinili mo lang.',
    ],
    tip: 'Gustong umalis ng katulong? Lalabas ang hiling niya sa pahinang {navCaretaker}. I-click ang {approveButton} o {declineButton}.',
  },
  {
    title: 'Mga notipikasyon',
    intro: 'Ipinapakita ng kampana ang mga paalala at ang ginawa ng mga katulong mo.',
    steps: [
      'I-click ang kampana para makita ang mga bagong mensahe.',
      'Pumunta sa {navSettings}, tapos {notificationSettingsRowLabel}. I-on ang mga paalalang gusto mo.',
      'Piliin kung kailan darating: ilang araw bago manganak, oras ng heat check, at gaano kaaga para sa gawain. I-click ang {saveSettingsButton}.',
      'Sa phone app, darating ang paalala sa oras nito, kahit gabi at kahit walang internet.',
    ],
    tip: 'Buksan ang phone app kahit isang beses kada linggo, para maihanda nito ang iyong mga paalala.',
  },
  {
    title: 'Ang iyong account',
    intro: 'Ang iyong login, wika at kaligtasan.',
    steps: [
      'Pumunta sa {navSettings}, tapos {accountSettingsRowLabel}. Palitan ang pangalan, email, phone o recovery email. I-click ang {saveChanges}.',
      'Para palitan ang email, i-type ang kasalukuyang password. Saka buksan ang link na ipapadala namin sa bagong email.',
      'I-click ang {changePassword} para palitan ito. Nakalimutan? I-click ang {authForgotPassword} sa login page. Piliin ang English o Tagalog sa {languageSettings}.',
      'Ang {daDeleteAccount} ay nasa {dangerZoneTitle}. Buburahin nito ang iyong mga farm habambuhay.',
    ],
    tip: 'Magdagdag ng recovery email. Makakatulong ito para malaman naming ikaw talaga kung ma-lock out ka.',
  },
]

/** The Owner guide in [language] (English when there's no other). */
export function ownerGuide(language: Language): GuideTopic[] {
  return language === 'tl' ? TL : EN
}
