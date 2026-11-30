// Generated from the "Web login demo, step by step" mockup (Main.dc.html).
// Do not edit by hand: change the mockup and generate again.
/* eslint-disable */
// @ts-nocheck
export function createDemoComponent(DCLogic) {

// One chip style for all; a status the app colours (tab, risk, task state)
// gets just a small dot in that colour.
const DOT = { green: '#10B981', amber: '#F59E0B', red: '#EF4444', pink: '#EC4899' };
const DOT_OF = {
  'In Gestation': 'green', 'Awaiting Check': 'amber', 'Needs Rebreeding': 'red', 'After Farrowing': 'pink',
  'Low': 'green', 'Medium': 'amber', 'High': 'red',
  'Due Today': 'amber', 'Due today': 'amber', 'Missing': 'red', 'Late': 'red', 'Completed': 'green',
};
const chips = (list) => list.map((text) => ({ text, style: 'display: inline-flex; align-items: center; padding: 5px 12px; border-radius: 8px; border: 1px solid #A7F3D0; background: #FFFFFF; color: #047857; font-size: 12px; font-weight: 600' }));
const STEPS = [
  { center: true, title: 'Welcome to the Sow2Track demo!', body: 'This is Dela Cruz Piggery, a pretend farm. This short tour shows you where things are. Nothing you do here is saved.' },
  { nav: 2, title: 'Add your sows and boars', body: 'Click Register Sow to add a sow. Click Register Boar to add a boar. You need both to record a breeding.', chips: chips(["Register Sow","Register Boar"]), note: 'Name each one by ear tag, ear notch or name, and add her pen. On a big farm, use Pen and Group by pen to find her fast.' },
  { nav: 1, title: 'Record a breeding', body: 'Go to Breeding & Farrowing and click Record Breeding. Pick the sow, the boar and the date.', chips: chips(["Record Breeding"]), lineLabel: 'Tabs:', line: 'In Gestation · Awaiting Check · Needs Rebreeding · After Farrowing', note: 'Her new breeding shows in Awaiting Check' },
  { nav: 1, title: 'Check if she is pregnant', body: 'The app tells you when to check her for heat: press her back, use the boar, or both. You can also record an ultrasound scan. No heat? Click Confirm Pregnant. Heat seen? Click Not pregnant, then Rebreed Sow.', chips: chips(["Record heat check","Confirm Pregnant","Not pregnant","Rebreed Sow"]), note: 'The app works out her due date for you' },
  { nav: 1, title: 'Giving birth and weaning', body: 'Before her due date, the app reminds you to clean the pen and move her. When she gives birth, click Farrowed. At weaning, pick the pen she goes back to.', chips: chips(["Mark as cleaned","Mark as moved","Farrowed","Record weaning","Piglets sold"]), note: 'Weaning is planned 30 days after she gives birth' },
  { nav: 6, title: 'Plan her care', body: 'Go to Vaccination & Care. When she is pregnant, click Apply all to add her vaccines and medicine. On the day, click Mark Done.', chips: chips(["Apply all","Mark Done"]), lineLabel: 'Kinds:', line: 'Vaccine · Medication · Practice', note: 'You can give a job to a caretaker' },
  { nav: 5, title: 'Check her health', body: 'Go to Health Assessment and click Start Assessment. Answer the short checklist. If she needs monitoring or attention, everyone is told right away. Use the search or Health issues to find sows with problems.', chips: chips(["Start Assessment","Health issues"]), lineLabel: 'Results:', line: 'Normal · Needs Monitoring · Needs Attention', note: 'Write what you did in Action Taken' },
  { nav: 4, title: 'Tasks and Calendar', body: 'Click New Task for other farm work. All work that is due shows in Tasks and on the Calendar.', chips: chips(["New Task"]), lineLabel: 'Tabs:', line: 'All · Due Today · Missing · Upcoming · Completed', note: 'Work not done on time moves to Missing' },
  { nav: 7, title: 'Invite your caretakers (optional)', body: 'Go to Caretaker and click Invite Caretaker. Type their email. They use the Android app.', chips: chips(["Invite Caretaker"]), note: 'Pick who does each job in “Who will do it?”' },
  { nav: 0, title: 'Start your day here', body: 'The Dashboard shows what is late and what is due today.', chips: chips([]), lineLabel: 'Tiles:', line: 'Late · Due today · To farrow in 7 days · Heat checks this week', note: 'The bell tells you too' },
  { center: true, done: true, title: 'You’ve seen the tour!', body: 'Now try it yourself: add a sow and a boar, record a breeding and confirm she is pregnant. Nothing is saved.' },
];
// Sidebar rows: 68 logo + 52 farm switcher + 8 padding, then 48 + 2 gap each.
const rowTop = (i) => 128 + i * 50 + (i > 1 ? 14 : 0);
const ROW = 'width: 100%; border: none; text-align: left; font-family: inherit; cursor: pointer; min-height: 48px; box-sizing: border-box; display: flex; align-items: center; gap: 12px; padding: 6px 12px; border-radius: 12px; position: relative; font-size: 14px; font-weight: 500; line-height: 1.35; ';
// Every value the page reads gets a default, so hidden parts never read an empty one.
const PATHS = ["fx.pbOpts","nav0","ic0","sub0","dot0","nav1","ic1","sub1","dot1","nav2","ic2","sub2","dot2","nav3","ic3","sub3","dot3","nav4","ic4","sub4","dot4","nav5","ic5","sub5","dot5","nav6","ic6","sub6","dot6","nav7","ic7","sub7","dot7","nav8","ic8","sub8","dot8","nav9","ic9","sub9","dot9","dateLabel","pDash","true","fx.dashTiles","fx.dashNone","fx.dashSome","false","fx.dashRows","pSows","countLine","onSowsTab","L.regSow","onBoarsTab","L.regBoar","L.sowsTabSows","L.boarsTab","searchText","noSow","hasSow","sowTabs","sowInTab","sc.cardStyle","sc.strip","sc.just","sc.badge","sc.id","sc.isTag","sc.isNotch","sc.isName","sc.idLine","sc.chip","sc.chipDot","sc.chipText","sc.panel","sc.open","sc.waiting","pc.day","sc.bredShort","sc.next","pc.fills","pc.marker","sc.win1","sc.win2","sc.gest","gc.left","gc.dueShort","gc.bar","gc.day","gc.pct","sc.registered","sowNotInTab","sowTabEmpty","noBoar","hasBoar","bc.cardStyle","bc.just","bc.id","bc.isTag","bc.isNotch","bc.isName","bc.idLine","bc.work","bc.registered","pBreed","L.recBreed","viewTabs","viewHintOn","viewHint","viewHintOff","showNothing","nothingText","showNoGest","showPending","pc.cardStyle","pc.strip","pc.flashOn","pc.flash","pc.sow","pc.sub","pc.unsuccessful","pc.statusLine","pc.editOn","pc.bredDate","pc.boarTag","pc.pending","pc.boar","pc.bredShort","pc.statusStyle","pc.status","pc.rows","pc.hasMeaning","pc.meaningBox","pc.meaningTitle","pc.mUp","pc.mCheck","pc.mBad","pc.meaningText","pc.noMeaning","pc.noneText","pc.list","pc.noChecks","L.heat","pc.showWho","tm.heatBox","tm.heatName","L.giveHeat","tm.heatGive","tm.heatBtn","tm.heatNote","pc.whoDone","pc.blockOn","pc.block","pc.remBell","pc.remOff","pc.remText","pc.heatBox","pc.heatDot","pc.heatTitle","pc.heatBody","pc.bottomOn","pc.bottomStyle","pc.bottomText","L.confirm","L.notPregnant","L.rebreed","pc.rebreedLabel","fx.showAfter","fx.afStrip","fx.afBox","fx.afBig","fx.afLeftOn","fx.afLeft","fx.afToday","fx.afWeanOn","fx.afBar","fx.afDay","fx.afPct","fx.afLitter","fx.afBy","fx.afEarlyOn","fx.afEarly","L.weanBtn","showGest","gc.cardStyle","gc.flashOn","gc.sub","gc.week","fx.cleanRow","fx.cleanText","fx.cleanTodo","L.markCleaned","fx.cleanDone","fx.moveRow","fx.moveText","fx.moveTodo","L.markMoved","fx.moveDone","tm.farrowOn","tm.farrowBox","tm.farrowName","L.giveFarrow","tm.farrowGive","tm.farrowBtn","tm.farrowNote","L.farrowed","L.lost","pCare","cr.groupGest","cr.nGest","cr.groupOpen","cr.nOpen","cr.showSow","cr.stageStyle","cr.stageDot","cr.stageText","cr.stageDayStyle","cr.stageDay","cr.noneInGroup","careLocked","careLockedText","careOpen","gc.bred","gc.due","cr.midLabel","cr.barFill","cr.barKnob","cr.tabs","cr.badgeStyle","cr.badge","cr.summary","careTodoList","L.recView","cr.recCount","L.applyAll","cr.noteOn","cr.note","cr.gridStyle","cr.bands","cr.cols","pHealth","hc.tabs","hc.normal","hc.mon","hc.att","hc.none","hc.card","hc.stageStyle","hc.stageDot","hc.stageText","hc.chip","hc.chipDot","hc.chipText","hc.problem","hc.box","hc.hasSigns","hc.signsStyle","hc.signsBold","hc.signsRest","hc.actWait","hc.actText","hc.actDone","hc.actNone","hc.hasProg","hc.progLeft","hc.progRight","hc.progBar","hc.lastStyle","hc.lastVal","hc.lastSub","hc.byStyle","hc.byVal","hc.bySub","hc.cycleStyle","hc.cycleVal","hc.dotStyle","nb.box","nb.title","nb.given","nb.valueStyle","nb.value","L.planCheck","nb.plusIcon","nb.planLabel","nb.hasNote","nb.noteStyle","nb.note","L.startAssess","hc.fresh","hc.again","hc.assessLabel","hc.viewSq","hc.histSq","pTeam","L.inviteBtn","tm.noActivity","tm.activity","tm.maria.initials","tm.maria.name","tm.pending","tm.pendingStyle","tm.maria.email","tm.invitedLine","tm.nothing","tm.noTeam","tm.joined","tm.cardStyle","tm.joinedLine","tm.tiles","tm.hasNext","tm.nextTitle","tm.nextDate","tm.noNext","tm.hasLast","tm.lastTitle","tm.lastDate","tm.noLast","L.giveTask","centered","popClass","center.title","center.body","isWelcome","isDone","spotlit","cardStyle","stepNo","card.title","card.body","card.hasChips","card.chips","card.hasLine","card.lineLabel","card.line","card.note","dots","mReg","rf.title","rf.how","rf.tagStyle","rf.notchStyle","rf.nameStyle","rf.sow","rf.boar","rf.typeErr","rf.idLabel","rf.idBox","rf.idText","rf.picked","rf.hint","rf.looks","rf.looksLabel","rf.penBox","rf.pen","rf.breed","rf.needOn","rf.needStyle","rf.need","L.submitReg","rf.submit","mBreed","L.bfSow","bfv.sowTextStyle","bfv.sowText","bfv.sowOpen","bfv.sowPlaceholder","L.bfOptSow","bfv.sowOption","bfv.sowErr","bf.date","L.bfBoar","bfv.boarTextStyle","bfv.boarText","bfv.boarOpen","bfv.boarPlaceholder","L.bfOptBoar","bfv.boarOption","bfv.boarErr","bf.due","L.submitBreed","mHeat","hm.sub","hm.results","hm.resultErr","hm.methods","hm.methodErr","hm.date","hm.hasMeaning","hm.box","hm.boxTitle","hm.mUp","hm.mCheck","hm.mBad","hm.meaning","L.saveHeat","mDialog","dg.circle","dg.green","dg.red","dg.cal","dg.title","dg.body","dg.noteOn","dg.note","dg.reasons","dg.onYes","dg.yesStyle","dg.yes","mRebreed","rb.date","rb.gapStyle","rb.gap","hg.chipStyle","hg.chip","hg.dayStyle","hg.days","hg.window","hg.fill","hg.marker","hg.callout","hg.msg","rb.boarText","rb.open","rb.opts","L.rebreedYes","toastOn","toast.style","toast.ok","toast.info","toast.text","toast.undo","practice","coachOn","coach.pop","coach.whenStyle","coach.when","coach.onParts","coach.partsOpen","coach.partsCount","coach.parts","coach.partsClosed","coach.tagOn","coach.tag","coach.title","coach.body","coach.backOn","coach.nextOn","coach.btnOn","coach.onBtn","coach.btnStyle","coach.btn","showReceipt","rc.tiles","rc.journey","rc.careRing","rc.careDone","rc.careTodo","rc.careBtn","rc.healthRing","rc.healthDone","rc.healthTodo","rc.healthBtn","rc.fwRing","rc.fwDone","rc.fwTodo","rc.fwBtn","rc.teamRing","rc.teamDone","rc.teamTodo","rc.teamBtn","rc.sitCount","rc.sits","rc.realStyle","mAssess","as.sub","as.form","as.stage","as.expected","as.date","as.qs","as.preview","as.previewBox","as.low","as.medium","as.high","as.riskLabel","as.hasSigns","as.signsLine","L.submitAssess","as.needStyle","as.result","as.head","as.why","as.signsBox","as.signs","as.noSigns","as.suggest","as.fuOn","as.fuPicks","as.fuNotSaved","L.fuSave","as.fuSaved","as.fuText","as.fuWhen","as.fuNotScheduled","L.fuSchedule","as.fuScheduled","as.fuWhenText","L.assessDone","cr.recOpen","cr.recHint","cr.recGroups","mInvite","L.inviteEmail","tm.email","tm.emailErr","tm.emailErrText","L.sendInvite","mHeatGive","tm.sow","tm.whoNoMe","tm.whoErr","tm.heatDue","L.heatGiveYes","mFarrowGive","tm.whoMe","L.farrowSave","mGive","tm.giveEmpty","tm.giveSome","tm.giveCount","tm.giveItems","tm.giveErr","L.giveYes","tm.giveBtn","mPlanCheck","tm.plan","L.planSave","readyOn","readyContinue","readySkip","mFarrowRes","fx.frSowLine","fx.frDate","fx.frBoxes","fx.frSum","fx.frErr","L.frTick","fx.frTickBox","fx.frTickOn","L.frSave","mWean","fx.weanTitle","fx.weanSub","fx.weanChoices","fx.weanIsW","fx.weanDate","fx.weanEarly","fx.weanEarlyText","fx.weanCountStyle","fx.weanCountVal","fx.weanOutOf","fx.weanLostOn","fx.weanLost","fx.weanIsEnd","fx.weanWhyLabel","fx.weanWhyCols","fx.weanWhys","fx.weanAny","fx.weanSum","L.weanYes","fx.weanBtnLabel","mLost","fx.lostTitle","fx.lostOpts","fx.lostErr","fx.lostDate","L.lostYes","mRebreedAsk","fx.raTitle","fx.raBody","L.askRebreed","L.askNotYet","L.askCull","mAsk","fx.askFarrow","fx.askPen","fx.askTitle","fx.askBody","fx.idHead","fx.idBig","fx.idSmall","fx.barLeft","fx.barRight","fx.barWin","fx.barFill","fx.askOnNo","fx.askOnYes","fx.askYesStyle","fx.askYes"];
const LISTS = ["fx.pbOpts","fx.dashTiles","fx.dashRows","sowTabs","pc.fills","viewTabs","pc.rows","pc.list","cr.tabs","cr.bands","cr.cols","col.cards","hc.tabs","tm.tiles","card.chips","dots","hm.results","hm.methods","dg.reasons","rb.opts","coach.parts","rc.tiles","rc.journey","rc.sits","as.qs","q.opts","as.signs","as.fuPicks","as.fuWhen","cr.recGroups","rg.rows","tm.whoNoMe","tm.whoMe","tm.giveItems","tm.plan","fx.frBoxes","fx.weanChoices","fx.weanWhys","fx.lostOpts"];
function withDefaults(v) {
  PATHS.forEach((path) => {
    const keys = path.split('.');
    let o = v;
    for (let i = 0; i < keys.length - 1; i++) { if (o[keys[i]] == null || typeof o[keys[i]] !== 'object') o[keys[i]] = {}; o = o[keys[i]]; }
    const last = keys[keys.length - 1];
    if (o[last] === undefined && !/^on(Click|Yes|Btn)$/.test(last)) o[last] = LISTS.includes(path) ? [] : '';
  });
  return v;
}

// After each click, scroll the glowing button into view inside its own
// scrolling area (the page, a window or a sheet).
function scrollToLit() {
  setTimeout(() => {
    try {
      const el = document.querySelector('[data-lit]') || document.querySelector('[style*="animation: glow"]') || document.querySelector('[style*="0 0 0 4px #10B981"]');
      if (!el || (el.closest && el.closest('[data-noscroll]'))) return;
      let p = el.parentElement;
      while (p && !(p.scrollHeight > p.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
      if (!p) return;
      const r = el.getBoundingClientRect();
      const pr = p.getBoundingClientRect();
      if (r.top >= pr.top + 8 && r.bottom <= pr.bottom - 190) return;
      p.scrollTo({ top: Math.max(0, p.scrollTop + (r.top - pr.top) - p.clientHeight / 3), behavior: 'smooth' });
    } catch (e) { /* preview without a page */ }
  }, 60);
}
// ===== Practice cycle: the app's own rules, nothing saved (shared by Web and Phone) =====
const START = '2026-11-30';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const toD = (iso) => new Date(iso + 'T00:00:00Z');
const addDays = (iso, n) => { const d = toD(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diffDays = (a, b) => Math.round((toD(b) - toD(a)) / 86400000);
const fmt = (iso) => { const d = toD(iso); return MONTHS[d.getUTCMonth()].slice(0, 3) + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); };
const short = (iso) => fmt(iso).replace(/, \d{4}$/, '');
const longDate = (iso) => { const d = toD(iso); return WEEKDAYS[d.getUTCDay()] + ', ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); };
const GESTATION = 114;
// What each way of identifying asks for (lib/identification.ts), with the
// practice's sample answer.
const ID_TEXT = {
  ear_tag: { label: 'Tag number', hint: 'The number printed on the ear tag.', short: 'Ear tag', sow: '105', boar: '201' },
  ear_notch: { label: 'Notch number', hint: 'Litter number - pig number, read from the ear notches.', short: 'Ear notch', sow: '23-4', boar: '12-1' },
  name: { label: 'Name', hint: 'The name you call them on the farm.', short: 'Name', sow: 'Bebang', boar: 'Big Boy' },
};

function simStart(page) {
  return {
    page, sowsTab: 'sows', view: 'awaiting', viewPicked: false, modal: null, drawer: false,
    sow: null, boar: null, br: null, today: START,
    form: { idType: null, tried: false },
    heat: { result: null, method: null, tried: false },
    np: 'other', toast: null, flash: null, careApplied: false, healthPlanned: false,
    side: null, receipt: false, careDone: false, healthDone: false,
    bf: { sow: false, boar: false, open: null, tried: false },
    careTab: 'before', careGroup: 'gest', assess: null, assessed: null,
    scenario: null, covered: {}, mainSnap: null,
  };
}

// ---- Her heat checks (lib/pregnancyCheck.ts) ----
function checkStatus(br, today, extra) {
  const checks = extra ? [...br.checks, extra] : br.checks;
  const day = diffDays(br.date, today);
  const decisive = checks.filter((c) => c.result !== 'no-heat');
  const last = decisive[decisive.length - 1];
  const noHeat = checks.filter((c) => c.result === 'no-heat');
  const hasFirst = noHeat.some((c) => c.day >= 18);
  const hasSecond = noHeat.some((c) => c.day >= 38);
  const scanYes = checks.some((c) => c.method === 'scan' && c.result === 'no-heat');
  let phase;
  if (last && last.result === 'heat') phase = 'heat-seen';
  else if (hasSecond || scanYes) phase = 'no-return';
  else if (day < 18) phase = 'before-first';
  else if (day <= 24) phase = hasFirst ? 'waiting-second' : 'first-due';
  else if (day < 38) phase = hasFirst ? 'waiting-second' : 'first-missed';
  else if (day <= 45) phase = 'second-due';
  else phase = 'second-missed';
  const suggestion = phase === 'heat-seen' ? 'unsuccessful' : phase === 'no-return' ? 'confirm' : null;
  const windows = {
    first: { from: addDays(br.date, 18), to: addDays(br.date, 24) },
    second: { from: addDays(br.date, 38), to: addDays(br.date, 45) },
  };
  const decided = suggestion !== null;
  const rows = [1, 2].map((round) => {
    const from = round === 1 ? 18 : 38;
    const to = round === 1 ? 24 : 45;
    const mine = checks.filter((c) => (round === 1 ? c.day < 38 : c.day >= 38));
    const lastIn = mine[mine.length - 1];
    let kind;
    if (lastIn) kind = lastIn.result === 'heat' ? 'bad' : 'done';
    else if (decided) kind = 'not-needed';
    else if (day < from) kind = 'upcoming';
    else if (day <= to) kind = 'due';
    else kind = 'missed';
    const w = round === 1 ? windows.first : windows.second;
    return {
      round, kind, from, to,
      label: round === 1 ? '1st heat check' : '2nd heat check',
      range: short(w.from) + ' – ' + short(w.to),
      text: kind === 'done' ? (lastIn.method === 'scan' ? '✓ Scan: pregnant · Day ' : '✓ No heat · Day ') + lastIn.day : kind === 'bad' ? '✗ Heat seen · Day ' + lastIn.day
        : { upcoming: 'Upcoming', due: 'Due now', missed: 'Missed', 'not-needed': 'Not needed' }[kind],
    };
  });
  // "What this means" (meaningOf)
  let meaning = null;
  if (last && last.result === 'heat') meaning = { tone: 'bad', text: 'She’s in heat — the breeding didn’t take, so she’s not pregnant. Breed her while she stands for the back-press test (usually within 12–24 hours), often again a day later.' };
  else if (scanYes) meaning = { tone: 'good', icon: 'check', text: 'The scan shows she is pregnant. You can confirm it now.' };
  else if (hasSecond) meaning = { tone: 'good', icon: 'check', text: 'She didn’t come back into heat — very likely pregnant. You can confirm it now.' };
  else if (hasFirst) meaning = { tone: 'good', icon: 'up', text: 'Good sign — she is likely pregnant. Next: 2nd heat check ' + short(windows.second.from) + ' – ' + short(windows.second.to) + '.' };
  const PHASE = {
    'before-first': ['Check her for heat from ' + short(windows.first.from) + ' (Day 18)', 'neutral'],
    'first-due': ['Check her for heat now', 'due'],
    'first-missed': ['1st check missed — check her now', 'missed'],
    'waiting-second': ['Likely pregnant · check again from ' + short(windows.second.from), 'neutral'],
    'second-due': ['Check her for heat again now', 'due'],
    'second-missed': ['2nd check missed — check her now', 'missed'],
    'no-return': ['No return to heat · very likely pregnant — you can confirm', 'good'],
    'heat-seen': ['Not pregnant · she is ready to breed again', 'bad'],
  };
  const block = day < 18 ? { hidden: true } : phase === 'waiting-second' && day < 38 ? { text: 'Available from ' + short(windows.second.from) + ' (Day 38)' } : phase === 'heat-seen' ? { text: 'She showed heat · mark Unsuccessful' } : phase === 'no-return' ? { text: 'Checks done · you can confirm' } : null;
  // The next heat check reminder (reminderLineOf) — at the farm's 6:00 AM.
  const inWindow = (w) => (today === w.to ? 'Reminder: today, 6:00 AM (last day)' : today === w.from ? 'Reminder: today · ' + short(w.to) + ', 6:00 AM (last day)' : 'Reminder: ' + short(w.to) + ', 6:00 AM (last day)');
  const reminder = decided ? null
    : phase === 'before-first' ? 'Reminder: ' + short(windows.first.from) + ', 6:00 AM'
    : phase === 'first-due' ? inWindow(windows.first)
    : phase === 'waiting-second' || phase === 'first-missed' ? 'Reminder: ' + short(windows.second.from) + ', 6:00 AM'
    : phase === 'second-due' ? inWindow(windows.second) : null;
  return { day, phase, suggestion, windows, decided, rows, meaning, status: PHASE[phase][0], tone: PHASE[phase][1], block, reminder, checks, heatSeen: Boolean(last && last.result === 'heat') };
}

// Days since the unsuccessful attempt (returnToHeatStatus): before / in / past the 18–24 window.
function heatGuide(failedDate, today) {
  const days = diffDays(failedDate, today);
  const phase = days < 18 ? 'before' : days <= 24 ? 'window' : 'beyond';
  const T = {
    before: { chip: 'Before window', text: '#1D4ED8', chipBg: '#EFF6FF', chipRing: '#BFDBFE', bar: '#3B82F6', callBg: '#EFF6FF', callText: '#1E40AF', msg: 'Before the usual return-to-heat window. Monitor for signs of heat.' },
    window: { chip: 'In heat window', text: '#047857', chipBg: '#ECFDF5', chipRing: '#A7F3D0', bar: '#10B981', callBg: '#ECFDF5', callText: '#065F46', msg: 'Usual return-to-heat window. Check for signs of heat.' },
    beyond: { chip: 'Past window', text: '#B45309', chipBg: '#FFFBEB', chipRing: '#FDE68A', bar: '#F59E0B', callBg: '#FFFBEB', callText: '#92400E', msg: "Beyond the usual window. Check the sow's reproductive status." },
  }[phase];
  return { days, phase, ...T, progress: Math.min(100, Math.round((Math.min(days, 24) / 24) * 100)), from: addDays(failedDate, 18), to: addDays(failedDate, 24) };
}

// ---- Health Assessment (lib/assessmentRules.ts) ----
const ASSESS_QS = [
  { sec: 'Eating & energy', key: 'appetite', label: 'Appetite', opts: [['normal', 'Normal'], ['reduced', 'Eating less'], ['none', 'Not eating']] },
  { key: 'activity', label: 'Activity', opts: [['normal', 'Normal'], ['less', 'Less active'], ['weak', 'Weak / won’t get up']] },
  { sec: 'Walking & body', key: 'movement', label: 'Legs & walking', opts: [['normal', 'Normal'], ['limping', 'Limping'], ['cannot', 'Can’t stand']] },
  { key: 'body', label: 'Body condition', opts: [['thin', 'Thin (ribs or hips show)'], ['good', 'Good'], ['fat', 'Too fat']] },
  { key: 'signs', multi: true, label: 'Body signs', opts: [['swelling', 'Swelling or lump'], ['wound', 'Wound or injury'], ['sores', 'Shoulder or body sores'], ['vulva', 'Vulva injury or bite'], ['skin', 'Skin redness or spots']] },
  { sec: 'Pregnancy signs', key: 'preg', multi: true, label: 'Pregnancy signs', opts: [['pus', 'Pus-like or bad-smelling discharge'], ['bleeding', 'Bleeding from the vulva'], ['early', 'Early farrowing or abortion (straining, or piglets expelled before the due date)']] },
  { sec: 'Behavior', key: 'behavior', label: 'Behavior', opts: [['normal', 'Normal'], ['restless', 'Restless'], ['isolating', 'Keeps to herself'], ['aggressive', 'Aggressive']] },
];
const SIGN = {
  'appetite.reduced': 'Eating less', 'appetite.none': 'Not eating', 'activity.less': 'Less active than usual', 'activity.weak': 'Weak / won’t get up',
  'movement.limping': 'Limping', 'movement.cannot': 'Can’t stand', 'body.thin': 'Thin', 'body.fat': 'Too fat',
  'signs.swelling': 'Swelling or lump', 'signs.wound': 'Wound or injury', 'signs.sores': 'Shoulder or body sores', 'signs.vulva': 'Vulva injury or bite', 'signs.skin': 'Skin redness or spots',
  'preg.pus': 'Pus-like or bad-smelling discharge', 'preg.bleeding': 'Bleeding from the vulva', 'preg.early': 'Early farrowing or abortion',
  'behavior.restless': 'Restless', 'behavior.isolating': 'Keeps to herself', 'behavior.aggressive': 'Aggressive',
};
const RED_SIGNS = ['appetite.none', 'activity.weak', 'movement.cannot', 'preg.bleeding', 'preg.early'];
function assessResult(a) {
  const complete = ASSESS_QS.every((q) => (q.multi ? a[q.key] !== null : a[q.key] !== ''));
  const codes = [];
  ASSESS_QS.forEach((q) => {
    if (q.multi) (a[q.key] || []).forEach((v) => codes.push(q.key + '.' + v));
    else if (a[q.key] && a[q.key] !== 'normal' && a[q.key] !== 'good') codes.push(q.key + '.' + a[q.key]);
  });
  const red = codes.filter((c) => RED_SIGNS.includes(c)).length;
  const watch = codes.length - red;
  const risk = red > 0 || watch >= 3 ? 'high' : watch > 0 ? 'medium' : 'low';
  return { complete, risk, signs: codes.map((c) => SIGN[c]) };
}
const RISK = {
  low: { label: 'Normal', short: 'Normal', head: '#047857', bg: '#ECFDF5', border: '#A7F3D0', text: '#047857', dot: '#10B981', suggest: 'No warning signs today. Continue regular care and make sure clean water is always available.' },
  medium: { label: 'Needs Monitoring', short: 'Monitoring', head: '#B45309', bg: '#FFFBEB', border: '#FDE68A', text: '#B45309', dot: '#F59E0B', suggest: 'Watch her closely and check her again within 1–2 days. Contact your veterinarian if she gets worse or doesn’t improve.' },
  high: { label: 'Needs Attention', short: 'Attention', head: '#B91C1C', bg: '#FEF2F2', border: '#FECACA', text: '#B91C1C', dot: '#EF4444', suggest: 'Check her yourself today and contact your veterinarian. Keep her comfortable with clean water and watch for changes.' },
};

// ---- Situations to practice (from the receipt) ----
const SITUATIONS = [
  { key: 'notPreg', title: 'She’s not pregnant', desc: 'Heat seen → Not pregnant → Rebreed', tag: 'Situation · Not pregnant' },
  { key: 'lost', title: 'Pregnancy lost', desc: 'She aborted → Needs Rebreeding', tag: 'Situation · Pregnancy lost' },
  { key: 'litterLost', title: 'Piglets lost', desc: 'All piglets died → her litter ends', tag: 'Situation · Piglets lost' },
  { key: 'normal', title: 'Health: Normal', desc: 'Green result · no follow-up needed', tag: 'Situation · Health: Normal', risk: 'low' },
  { key: 'monitor', title: 'Health: Needs Monitoring', desc: 'Record what was done · recheck in 3 days', tag: 'Situation · Needs Monitoring', risk: 'medium' },
  { key: 'attention', title: 'Health: Needs Attention', desc: 'Call the vet · recheck tomorrow', tag: 'Situation · Needs Attention', risk: 'high' },
  { key: 'scan', title: 'Ultrasound scan', desc: 'Scan says pregnant → Confirm Pregnant', tag: 'Situation · Ultrasound scan' },
  { key: 'sold', title: 'Piglets sold', desc: 'Weaning → her pen → piglets sold', tag: 'Situation · Piglets sold' },
];
// The answers each health situation asks for (everything else Normal / Good / None).
const TARGET = {
  normal: { appetite: 'normal', activity: 'normal', movement: 'normal', body: 'good', signs: [], preg: [], behavior: 'normal' },
  monitor: { appetite: 'reduced', activity: 'normal', movement: 'normal', body: 'good', signs: [], preg: [], behavior: 'normal' },
  attention: { appetite: 'none', activity: 'normal', movement: 'normal', body: 'good', signs: [], preg: [], behavior: 'normal' },
};
const FOLLOW_PICKS = ['Called the vet', 'Gave medication', 'Isolated the sow', 'Watched closely', 'Changed feed / water', 'Nothing yet'];
const FOLLOW_WANT = { monitor: 'Watched closely', attention: 'Called the vet' };
const recheckDays = (risk) => (risk === 'high' ? 1 : 3);
function situationDone(s) {
  const sc = s.scenario;
  if (!sc) return false;
  if (sc === 'notPreg') return Boolean(s.br && s.br.attempt >= 2);
  if (sc === 'scan') return Boolean(s.br && s.br.status === 'gestation' && !s.modal);
  if (sc === 'sold') return Boolean(s.br && s.br.sold && !s.modal);
  if (sc === 'litterLost') return Boolean(s.br && s.br.status === 'weaned' && s.br.endReason === 'died' && !s.modal);
  if (sc === 'lost') return Boolean(s.br && s.br.status === 'unsuccessful' && s.br.reason === 'lost' && !s.modal);
  const want = SITUATIONS.find((x) => x.key === sc).risk;
  const a = s.assessed;
  return Boolean(a && !s.modal && a.risk === want && (want === 'low' || (a.actionSaved && a.scheduled)));
}

// ---- What happens on each click ----
// ---- Jump to a part ----
const PARTS = [
  ['register', 'Register sow & boar'], ['breeding', 'Record breeding'], ['heat', 'Heat checks'], ['confirm', 'Confirm pregnancy'],
  ['care', 'Vaccination & Care'], ['health', 'Health Assessment'], ['farrow', 'Farrowing & weaning'], ['team', 'Caretaker & tasks'], ['situations', 'Other situations'],
];
// Which parts are finished (checked after every click).
function partsDone(s) {
  const br = s.br;
  const noHeat = br ? br.checks.filter((c) => c.result === 'no-heat').length : 0;
  const pregnant = Boolean(br && br.status === 'gestation');
  return {
    register: Boolean(s.sow && s.boar), breeding: Boolean(br), heat: pregnant || noHeat >= 2 || Boolean(br && br.attempt >= 2),
    confirm: pregnant, care: Boolean(s.careDone), health: Boolean(s.healthDone), farrow: Boolean(s.fwDone), team: Boolean(s.teamDone),
    situations: SITUATIONS.every((x) => s.covered && s.covered[x.key]),
  };
}
// The part the practice is in now.
function partNow(s) {
  if (s.side === 'team') return 'team';
  if (s.side === 'farrow') return 'farrow';
  if (s.receipt || s.scenario) return 'situations';
  if (s.side === 'care') return 'care';
  if (s.side === 'health') return 'health';
  if (!s.sow || !s.boar) return 'register';
  if (!s.br) return 'breeding';
  if (s.br.status === 'gestation') return 'situations';
  const noHeat = s.br.checks.filter((c) => c.result === 'no-heat').length;
  return noHeat >= 2 ? 'confirm' : 'heat';
}
// Everything a part needs, already done (the practice's sample sow and boar).
function jumpTo(s, part) {
  const keep = { parts: s.parts, covered: s.covered || {}, partsOpen: false };
  const base = { ...simStart('dash'), ...keep };
  if (part === 'register') return { ...base, page: 'sows' };
  const sow = s.sow || { id: '105', idType: 'ear_tag', breed: 'Landrace', pen: '3', registered: START };
  const boar = s.boar || { id: '201', idType: 'ear_tag', breed: 'Duroc', pen: '2', registered: START };
  const withPigs = { ...base, sow, boar };
  if (part === 'team') return teamStart({ ...withPigs, mainSnap: null });
  if (part === 'farrow') return fwStart({ ...withPigs, mainSnap: null });
  if (part === 'breeding') return { ...withPigs, page: 'breed', view: 'awaiting' };
  const bred = { date: START, first: START, attempt: 1, status: 'pending', checks: [] };
  if (part === 'heat') return { ...withPigs, page: 'breed', view: 'awaiting', br: bred };
  const twoChecks = [{ day: 18, result: 'no-heat', method: 'back-pressure' }, { day: 38, result: 'no-heat', method: 'back-pressure' }];
  const day38 = addDays(START, 38);
  if (part === 'confirm') return { ...withPigs, page: 'breed', view: 'awaiting', today: day38, br: { ...bred, checks: twoChecks } };
  const pregnant = { ...withPigs, today: day38, view: 'gestation', br: { ...bred, checks: twoChecks, status: 'gestation', confirmed: day38 } };
  if (part === 'care') return { ...pregnant, side: 'care', page: 'care' };
  if (part === 'health') return { ...pregnant, side: 'health', page: 'health' };
  const snap = { ...pregnant, page: 'breed' };
  return { ...snap, receipt: true, mainSnap: snap };
}
function simAct(s, type, arg) {
  const next = simAct0(s, type, arg);
  return { ...next, parts: { ...(s.parts || {}), ...Object.fromEntries(Object.entries(partsDone(next)).filter(([, v]) => v)) } };
}
function simAct0(s, type, arg) {
  const n = { ...s, toast: null, flash: null };
  const ok = (text, extra) => ({ text, tone: 'success', ...extra });
  const info = (text) => ({ ...n, toast: { text, tone: 'info' } });
  const breedView = () => (!s.br ? 'awaiting' : s.br.status === 'gestation' ? 'gestation' : s.br.status === 'unsuccessful' ? 'rebreed' : 'awaiting');
  const tr = teamAct(s, n, type, arg, ok);
  if (tr) return tr;
  const fr = fwAct(s, n, type, arg, ok);
  if (fr) return fr;
  switch (type) {
    case 'nav':
      return { ...n, page: arg, drawer: false, modal: null, view: arg === 'breed' ? breedView() : s.view };
    case 'menu': return { ...n, drawer: !s.drawer };
    case 'info': return info(arg);
    case 'sowsTab': return { ...n, sowsTab: arg };
    case 'view': return { ...n, view: arg, viewPicked: true };
    case 'close': return { ...n, modal: null };
    case 'openReg':
      if (arg === 'sow' && s.sow) return info('In this practice, one sow is enough. You can add more in the app.');
      if (arg === 'boar' && s.boar) return info('In this practice, one boar is enough. You can add more in the app.');
      return { ...n, modal: arg, form: { idType: null, tried: false } };
    case 'idType': return { ...n, form: { ...s.form, idType: arg } };
    case 'submitReg': {
      if (!s.form.idType) return { ...n, form: { ...s.form, tried: true } };
      const t = ID_TEXT[s.form.idType];
      if (s.modal === 'sow') return { ...n, modal: null, sow: { id: t.sow, idType: s.form.idType, breed: 'Landrace', pen: '3', registered: s.today }, toast: ok('Sow added'), flash: 'sow' };
      return { ...n, modal: null, boar: { id: t.boar, idType: s.form.idType, breed: 'Duroc', pen: '2', registered: s.today }, toast: ok('Boar registered'), flash: 'boar' };
    }
    case 'openBreed':
      if (!s.sow) return info('No sows available. Register a sow first.');
      if (s.br) return info('No sows available. All sows currently have an active breeding.');
      if (!s.boar) return info('No boars registered. Register a boar so it can be selected when recording a breeding.');
      return { ...n, modal: 'breed', bf: { sow: false, boar: false, open: null, tried: false } };
    case 'bfOpen': return { ...n, bf: { ...s.bf, open: s.bf.open === arg ? null : arg } };
    case 'bfPick': return { ...n, bf: { ...s.bf, [arg]: true, open: null } };
    case 'submitBreed':
      if (!s.bf.sow || !s.bf.boar) return { ...n, bf: { ...s.bf, tried: true, open: null } };
      return { ...n, modal: null, page: 'breed', view: 'awaiting', viewPicked: false, br: { date: s.today, first: s.today, attempt: 1, status: 'pending', checks: [] }, toast: ok('Breeding recorded — confirm pregnancy when ready.'), flash: 'card' };
    case 'skip': return { ...n, today: addDays(s.br.date, arg), view: breedView() };
    case 'openHeat': return { ...n, modal: 'heat', heat: { result: null, method: null, tried: false } };
    case 'heatResult': return { ...n, heat: { ...s.heat, result: arg } };
    case 'heatMethod': {
      // Pressing and the boar can be picked together; a scan stands alone.
      let m = (s.heat.method || '').split('+').filter(Boolean);
      if (m.includes(arg)) m = m.filter((x) => x !== arg);
      else m = arg === 'scan' ? ['scan'] : [...m.filter((x) => x !== 'scan'), arg];
      return { ...n, heat: { ...s.heat, method: m.length ? m.join('+') : null } };
    }
    case 'saveHeat': {
      if (!s.heat.result || !s.heat.method) return { ...n, heat: { ...s.heat, tried: true } };
      const day = diffDays(s.br.date, s.today);
      return { ...n, modal: null, br: { ...s.br, checks: [...s.br.checks, { day, result: s.heat.result, method: s.heat.method }] }, toast: ok('Heat check saved.'), flash: 'saved' };
    }
    case 'openConfirm': return { ...n, modal: 'confirm' };
    case 'confirmYes':
      return { ...n, modal: null, view: 'gestation', viewPicked: false, br: { ...s.br, status: 'gestation', confirmed: s.today }, toast: ok('confirm'), flash: 'moved' };
    case 'openNotPreg': return { ...n, modal: 'notPreg', np: checkStatus(s.br, s.today).heatSeen ? 'heat-seen' : 'other' };
    case 'npReason': return { ...n, np: arg };
    case 'npYes':
      return { ...n, modal: null, view: 'rebreed', viewPicked: false, br: { ...s.br, status: 'unsuccessful', failed: s.br.date, reason: s.np }, toast: ok('moved', { undo: true }), flash: 'moved' };
    case 'undo':
      return { ...n, view: 'awaiting', br: { ...s.br, status: 'pending' }, toast: ok('Undone — back to Awaiting Check.'), flash: 'moved' };
    case 'openRebreed': return { ...n, modal: 'rebreed', rbBoar: 'same', rbOpen: false };
    case 'rbOpen': return { ...n, rbOpen: !s.rbOpen };
    case 'rbPick': return { ...n, rbBoar: arg, rbOpen: false };
    case 'rebreedYes':
      return { ...n, modal: null, view: 'awaiting', viewPicked: false, br: { ...s.br, date: s.today, attempt: s.br.attempt + 1, status: 'pending', checks: [], failed: null }, toast: ok('rebreed'), flash: 'moved' };
    case 'applyAll':
      if (!s.br || s.br.status !== 'gestation') return info('Planning opens once the pregnancy is confirmed.');
      return { ...n, modal: 'applyAsk' };
    case 'recOpen': return { ...n, modal: 'recModal' };
    case 'recAdd': {
      const tab = s.careTab || 'before';
      const list = [...careAddedOf(s, tab), arg];
      const all = list.length >= CARE_SECTIONS[tab].rec.length;
      return { ...n, modal: all ? null : 'recModal', careAdded: { ...(s.careAdded || {}), [tab]: list }, [CARE_FLAG[tab]]: all || s[CARE_FLAG[tab]], careDone: (tab === 'before' && s.side === 'care') || s.careDone, toast: ok('Record saved'), flash: 'care' };
    }
    case 'applyYes': {
      const tab = s.careTab || 'before';
      const flag = tab === 'before' ? 'careApplied' : tab === 'after' ? 'careAppliedAfter' : 'careAppliedPig';
      const leftN = CARE_SECTIONS[tab].rec.length - careAddedOf(s, tab).length;
      return { ...n, modal: null, [flag]: true, careDone: (s.side === 'care' && tab === 'before') || s.careDone, toast: ok('Added ' + leftN + ' recommended record(s)'), flash: 'care' };
    }
    case 'openAssess':
      return { ...n, modal: 'assess', assess: { appetite: '', activity: '', movement: '', body: '', signs: null, preg: null, behavior: '', tried: false, done: null } };
    case 'ans': return { ...n, assess: { ...s.assess, [arg[0]]: arg[1] } };
    case 'ansMulti': {
      const cur = s.assess[arg[0]];
      const list = arg[1] === 'none' ? [] : (cur || []).includes(arg[1]) ? cur.filter((x) => x !== arg[1]) : [...(cur || []), arg[1]];
      return { ...n, assess: { ...s.assess, [arg[0]]: arg[1] !== 'none' && list.length === 0 ? null : list } };
    }
    case 'submitAssess': {
      const r = assessResult(s.assess);
      if (!r.complete) return { ...n, assess: { ...s.assess, tried: true } };
      const fu = { picks: [], saved: false, when: recheckDays(r.risk), scheduled: false };
      return { ...n, assess: { ...s.assess, done: { ...r, fu } }, assessed: { ...r, date: s.today, actionSaved: false, scheduled: false }, toast: ok('Assessment saved to condition history') };
    }
    case 'fuPick': {
      const fu = s.assess.done.fu;
      const picks = arg === 'Nothing yet' ? (fu.picks.includes(arg) ? [] : [arg]) : fu.picks.includes(arg) ? fu.picks.filter((x) => x !== arg) : [...fu.picks.filter((x) => x !== 'Nothing yet'), arg];
      return { ...n, assess: { ...s.assess, done: { ...s.assess.done, fu: { ...fu, picks } } } };
    }
    case 'fuSave': {
      const fu = s.assess.done.fu;
      if (!fu.picks.length) return info('Pick what was done first.');
      return { ...n, assess: { ...s.assess, done: { ...s.assess.done, fu: { ...fu, saved: true } } }, assessed: { ...s.assessed, actionSaved: true, action: fu.picks.join(' · ') }, toast: ok('Action recorded') };
    }
    case 'fuWhen': { const fu = s.assess.done.fu; return { ...n, assess: { ...s.assess, done: { ...s.assess.done, fu: { ...fu, when: arg } } } }; }
    case 'fuSchedule': {
      const fu = s.assess.done.fu;
      const due = addDays(s.today, fu.when);
      return { ...n, healthPlanned: true, recheck: due, assess: { ...s.assess, done: { ...s.assess.done, fu: { ...fu, scheduled: true } } }, assessed: { ...s.assessed, scheduled: true, recheck: due }, toast: ok('Recheck scheduled') };
    }
    case 'viewAssess':
      return s.assessed ? { ...n, modal: 'assess', assess: { appetite: '', activity: '', movement: '', body: '', signs: null, preg: null, behavior: '', tried: false, done: { ...s.assessed, fu: { picks: s.assessed.action ? s.assessed.action.split(' · ') : [], saved: Boolean(s.assessed.actionSaved), when: recheckDays(s.assessed.risk), scheduled: Boolean(s.assessed.scheduled) } } } } : info('Nothing to view yet — she has no health check this cycle.');
    case 'assessDone': return { ...n, modal: null, healthDone: s.side === 'health' || s.healthDone, flash: 'health' };
    case 'health':
      return s.side === 'health' ? { ...n, healthPlanned: true, side: null, receipt: true, healthDone: true } : { ...n, healthPlanned: true, toast: ok(arg === 'plan' ? 'Health check planned.' : 'Assessment saved.') };
    case 'skipAll': {
      // A part or situation: back to the summary as it was.
      if (s.side || s.scenario) return simAct(s, 'receipt');
      // The first cycle not finished yet: set her up pregnant, then the summary.
      const ready = s.br && s.br.status === 'gestation' ? s : { ...pregnantOf(s), covered: s.covered || {} };
      return simAct({ ...ready, modal: null }, 'receipt');
    }
    case 'receipt': case 'back': {
      if (s.side === 'farrow') {
        const base = s.mainSnap || s.fwBase;
        return { ...base, toast: null, flash: null, receipt: true, side: null, modal: null, drawer: false, fwDone: true, team: s.team || base.team, mainSnap: { ...base, fwDone: true, team: s.team || base.team }, covered: s.covered, parts: s.parts };
      }
      if (s.side === 'team') {
        const base = s.mainSnap || { ...s, side: null, page: 'breed', view: 'gestation', modal: null, mainSnap: null };
        return { ...base, toast: null, flash: null, receipt: true, side: null, modal: null, drawer: false, team: s.team, teamDone: true, mainSnap: { ...base, team: s.team, teamDone: true }, covered: s.covered, parts: s.parts };
      }
      if (s.scenario) {
        const base = s.mainSnap || s;
        const done = situationDone(s);
        return { ...base, toast: null, flash: null, receipt: true, side: null, modal: null, drawer: false, scenario: null, mainSnap: base,
          covered: { ...s.covered, ...(done ? { [s.scenario]: true } : {}) },
          healthDone: base.healthDone || (done && s.scenario !== 'notPreg') };
      }
      const snap = { ...n, receipt: false, side: null, modal: null, drawer: false, toast: null, flash: null };
      const covered = { ...s.covered, main: true };
      if (s.assessed) { const hit = SITUATIONS.find((x) => x.risk === s.assessed.risk); if (hit && (hit.risk === 'low' || (s.assessed.actionSaved && s.assessed.scheduled))) covered[hit.key] = true; }
      return { ...n, receipt: true, side: null, modal: null, drawer: false, mainSnap: { ...snap, covered }, covered };
    }
    case 'scenario': {
      const base = { ...(s.mainSnap || s), toast: null, flash: null, receipt: false, modal: null, drawer: false, covered: s.covered, mainSnap: s.mainSnap || s };
      if (arg === 'litterLost') {
        const due = addDays(base.br.date, GESTATION);
        return { ...base, scenario: 'litterLost', side: null, page: 'breed', view: 'after', today: addDays(due, 9), careApplied: true, br: { ...base.br, status: 'farrowed' },
          fw: { cleaned: addDays(due, -10), moved: addDays(due, -7), done: ['Deworming', 'Antibiotic Injection'], doneBefore: addDays(due, -10), farrowed: { date: due, ...LITTER }, weaned: null, dash: true } };
      }
      if (arg === 'lost') return { ...base, scenario: 'lost', side: null, page: 'breed', view: 'gestation' };
      if (arg === 'scan') {
        return { ...base, scenario: 'scan', side: null, page: 'breed', view: 'awaiting', today: addDays(START, 28),
          br: { date: START, first: START, attempt: 1, status: 'pending', checks: [] } };
      }
      if (arg === 'sold') {
        const due = addDays(base.br.date, GESTATION);
        return { ...base, scenario: 'sold', side: null, page: 'breed', view: 'after', today: addDays(due, 30), careApplied: true, br: { ...base.br, status: 'farrowed' }, backPen: null, soldCount: '',
          fw: { cleaned: addDays(due, -10), moved: addDays(due, -7), done: ['Deworming', 'Antibiotic Injection'], doneBefore: addDays(due, -10), farrowed: { date: due, ...LITTER }, weaned: null, dash: true } };
      }
      if (arg === 'notPreg') {
        return { ...base, scenario: 'notPreg', side: null, page: 'breed', view: 'awaiting', today: addDays(START, 18),
          br: { date: START, first: START, attempt: 1, status: 'pending', checks: [] } };
      }
      return { ...base, scenario: arg, side: 'health', page: 'health', assessed: null, healthPlanned: false, recheck: null };
    }
    case 'penBackPick': return { ...n, backPen: arg };
    case 'penBackYes': if (!s.backPen) return n; return { ...n, modal: null, sow: { ...s.sow, pen: s.backPen }, toast: { text: s.sow.id + ' moved back to Pen ' + s.backPen, tone: 'ok' } };
    case 'soldSkip': return { ...n, today: addDays(s.today, 15) };
    case 'openSold': return { ...n, modal: 'sold', soldCount: '' };
    case 'soldCount': return { ...n, soldCount: '10' };
    case 'soldYes': if (!s.soldCount) return n; return { ...n, modal: null, br: { ...s.br, sold: { count: 10, date: s.today } }, toast: { text: '10 piglets sold · their care plans are closed', tone: 'ok' } };
    case 'side': return { ...n, receipt: false, side: arg, page: arg, drawer: false };
    case 'toastClose': return { ...n };
    case 'set': return { ...n, ...arg };
    case 'partsMenu': return { ...n, partsOpen: !s.partsOpen };
    case 'jump': return jumpTo(s, arg);
    default: return n;
  }
}

// ---- Farrowing & weaning: pen cleaning, the move, Farrowing Result, After Farrowing, weaning ----
const WEAN_DAYS = 30;
const LITTER = { total: 12, alive: 11, still: 1, mumm: 0 };
const LOST_REASONS = [['returned-to-heat', 'She came back into heat'], ['aborted', 'She aborted'], ['negative-scan', 'Scan showed she’s not pregnant'], ['not-farrowed', 'She didn’t farrow by her due date'], ['other', 'Other']];
const LITTER_END = [['weaned', 'Weaned', 'Record weaning'], ['died', 'All piglets died', 'Record litter lost'], ['fostered', 'Moved to another sow', 'Record piglets moved']];
const dueOf = (S) => addDays(S.br.date, GESTATION);
// Sow 105 pregnant on Day 38, her care applied (from the summary, or set up for a jump).
function pregnantOf(s) {
  if (s.br && s.br.status === 'gestation') return { ...s, side: null, modal: null, receipt: false, scenario: null };
  const sow = s.sow || { id: '105', idType: 'ear_tag', breed: 'Landrace', pen: '3', registered: START };
  const boar = s.boar || { id: '201', idType: 'ear_tag', breed: 'Duroc', pen: '2', registered: START };
  const d38 = addDays(START, 38);
  const checks = [{ day: 18, result: 'no-heat', method: 'back-pressure' }, { day: 38, result: 'no-heat', method: 'back-pressure' }];
  return { ...simStart('breed'), sow, boar, today: d38, view: 'gestation', br: { date: START, first: START, attempt: 1, status: 'gestation', checks, confirmed: d38 }, covered: s.covered || {}, parts: s.parts };
}
function fwStart(s) {
  const base = s.mainSnap || pregnantOf(s);
  return {
    ...base, toast: null, flash: null, receipt: false, modal: null, drawer: false, scenario: null,
    side: 'farrow', page: 'breed', view: 'gestation', careApplied: true,
    fw: { cleaned: null, moved: null, done: [], doneBefore: null, farrowed: null, weaned: null, dash: false },
    fwBase: base, mainSnap: s.mainSnap || null, covered: s.covered || base.covered || {}, parts: s.parts, team: s.team || base.team,
  };
}
function fwAct(s, n, type, arg, ok) {
  const fw = s.fw || {};
  const setF = (patch) => ({ ...fw, ...patch });
  const info = (text) => ({ ...n, toast: { text, tone: 'info' } });
  switch (type) {
    case 'farrow': return fwStart(s);
    case 'fwSkip': {
      const due = dueOf(s);
      const to = { clean: addDays(due, -10), move: addDays(due, -7), due, wean: fw.farrowed ? addDays(fw.farrowed.date, WEAN_DAYS) : due }[arg];
      return { ...n, today: to, fw: arg === 'clean' ? setF({ doneBefore: to }) : fw, view: arg === 'wean' ? 'after' : s.view };
    }
    case 'dashGo': return arg === 'care' ? { ...n, page: 'care', careTab: 'before', careGroup: 'gest', fw: setF({ dash: true }) } : { ...n, page: 'breed', view: arg, fw: setF({ dash: true }) };
    case 'markCleaned': {
      const from = addDays(dueOf(s), -10);
      if (s.today < from) return info('You can mark it from ' + short(from) + '.');
      return { ...n, fw: setF({ cleaned: s.today }), flash: 'pen' };
    }
    case 'markMoved': {
      const from = addDays(dueOf(s), -7);
      if (s.today < from) return info('You can mark her as moved from ' + short(from) + ' (7 days before farrowing).');
      return { ...n, modal: 'penAsk' };
    }
    case 'penYes': return { ...n, modal: null, fw: setF({ moved: s.today }), flash: 'pen' };
    case 'careDone': return { ...n, fw: setF({ done: [...(fw.done || []), arg] }), toast: ok('Marked as done.'), flash: 'careDone' };
    case 'openFarrow': return { ...n, modal: 'farrowRes', fr: { filled: false, tick: false, tried: false } };
    case 'frFill': return { ...n, fr: { ...s.fr, filled: true, tried: false } };
    case 'frTick': return { ...n, fr: { ...s.fr, tick: !s.fr.tick } };
    case 'frSave': return s.fr.filled ? { ...n, modal: 'farrowAsk' } : { ...n, fr: { ...s.fr, tried: true } };
    case 'frBack': return { ...n, modal: 'farrowRes' };
    case 'frYes':
      return { ...n, modal: null, view: 'after', br: { ...s.br, status: 'farrowed' }, fw: setF({ farrowed: { date: s.today, ...LITTER }, done: s.fr.tick ? [...(fw.done || []), 'Antibiotic Injection'] : fw.done }),
        toast: ok(s.fr.tick ? 'Farrowing result saved · 1 farrowing-day item recorded as given' : 'Farrowing result saved'), flash: 'after' };
    case 'openWean': return { ...n, modal: 'wean', weanReason: null, weanCount: '', weanWhy: null };


    case 'weanReason': return arg === 'weaned' && diffDays(fw.farrowed.date, s.today) < 21 ? n : { ...n, weanReason: arg, weanWhy: null };
    case 'weanCount': return { ...n, weanCount: String(fw.farrowed.alive - 1) };
    case 'weanWhy': return { ...n, weanWhy: s.weanWhy === arg ? null : arg };
    case 'weanYes':
      if (!s.weanReason || (s.weanReason === 'weaned' && !s.weanCount)) return n;
      return { ...n, modal: s.scenario === 'sold' ? 'penBack' : null, backPen: null, br: { ...s.br, status: 'weaned', endReason: s.weanReason }, fw: setF({ weaned: s.today }), toast: ok(s.sow.id + '’s piglets saved. She’s now Open and can be bred again. Watch for her heat signs.' + (diffDays(fw.farrowed.date, s.today) < 21 ? ' If you skip her first heat, her next one comes about 3 weeks later.' : '')) };
    case 'openLost': return { ...n, modal: 'lost', lostReason: null, lostTried: false };
    case 'lostReason': return { ...n, lostReason: arg, lostTried: false };
    case 'lostYes':
      if (!s.lostReason) return { ...n, lostTried: true };
      return { ...n, view: 'rebreed', viewPicked: false, br: { ...s.br, status: 'unsuccessful', reason: 'lost', lostReason: s.lostReason, failedOn: s.today }, modal: 'rebreedAsk', toast: ok(s.sow.id + '’s pregnancy marked as lost') };
    case 'askRebreed': return { ...n, modal: 'rebreed', rbBoar: 'same', rbOpen: false };
    case 'askNotYet': return { ...n, modal: null };
    case 'askCull': return info('In the app, this opens her page with Archive open.');
    default: return null;
  }
}
// The helper card during Farrowing & weaning.
function fwGuide(s, phone, g, tap) {
  const fw = s.fw;
  const low = tap.toLowerCase();
  const due = dueOf(s);
  const clean = addDays(due, -10), move = addDays(due, -7);
  const navTo = (page, row, label, body) => (phone && !s.drawer ? g('Open the menu', tap + ' the menu ☰ at the top left.', ['menu']) : g('Go to ' + label, (body ? body + ' ' : '') + tap + ' ' + label + (phone ? '.' : ' in the menu.'), [phone ? 'row' + row : 'nav:' + page]));
  const onBreed = (view, viewLabel) => {
    if (s.page !== 'breed') return navTo('breed', 0, 'Breeding & Farrowing');
    if (s.view !== view) return g('Open ' + viewLabel, tap + ' the ' + viewLabel + ' tab.', ['view:' + view]);
    return null;
  };
  if (s.modal === 'penAsk') return g('Mark her as moved', 'This also marks “Transfer to Farrowing Pen” done on Vaccination & Care. ' + tap + ' Mark as moved.', ['penYes']);
  if (s.modal === 'farrowRes') {
    if (!s.fr.filled) return g('Her litter', tap + ' the Total Born box. The practice fills in her litter: 12 born, 11 alive, 1 stillborn, 0 mummified.', ['frFill']);
    if (!s.fr.tick) return g('On farrowing day', 'Her Antibiotic Injection was planned for today. Tick it — it’s recorded as given.', ['frTick']);
    return g('Save it', 'The line under the boxes adds them up. ' + tap + ' Save Farrowing Result.', ['frSave']);
  }
  if (s.modal === 'farrowAsk') return g('Check and save', 'Look at her ear tag: is it 105? It shows her day too: Day 114, right on time. ' + tap + ' Save Farrowing Result.', ['frYes']);
  if (s.modal === 'wean') return !s.weanReason ? g('What happened to her piglets?', 'They are 30 days old today. Pick “Weaned”.', ['weanOpt:weaned']) : !s.weanCount ? g('How many were weaned?', tap + ' the box: 10 of her 11 piglets were weaned.', ['weanCount']) : g('Save it', 'The app shows what happens next: her piglets are done and she can be bred again. ' + tap + ' Save.', ['weanYes']);
  if (!fw.cleaned) {
    if (s.today < clean) return g('Getting ready to farrow', 'Her pen cleaning is on ' + short(clean) + ', 10 days before she farrows. Let’s skip ahead. (Her vaccines before that are marked done on their days.)', [], { act: ['fwSkip', 'clean'], actLabel: 'Skip to ' + short(clean) });
    if (!phone && !fw.dash) {
      if (s.page !== 'dash') return navTo('dash', 0, 'Dashboard', 'Start your day on the Dashboard.');
      return g('Due today', 'The Dashboard lists what’s due: her pen cleaning and her deworming. Click Clean Farrowing Pen to open it.', ['dashRow0']);
    }
    const b = onBreed('gestation', 'In Gestation');
    if (b) return phone && s.page !== 'breed' ? g('Today: clean her pen', 'The app reminds you on the day. ' + tap + ' the menu ☰, then Breeding & Farrowing.', ['menu']) : b;
    return g('Clean her pen', 'Clean her pen, then ' + low + ' Mark as cleaned.', ['markCleaned']);
  }
  if (!(fw.done || []).includes('Deworming')) {
    if (s.page !== 'care') return navTo('care', 5, 'Vaccination & Care', 'Her deworming is due today too.');
    if ((s.careTab || 'before') !== 'before') return g('Open Before Farrowing', tap + ' the Before Farrowing tab.', ['careTab:before']);
    return g('Mark her care done', 'Give her the deworming, then ' + low + ' Mark Done on its card.', ['careDone']);
  }
  if (!fw.moved) {
    if (s.today < move) return g('Move her', 'She moves to the farrowing pen 7 days before farrowing (' + short(move) + '). Let’s skip ahead.', [], { act: ['fwSkip', 'move'], actLabel: 'Skip to ' + short(move) });
    const b = onBreed('gestation', 'In Gestation');
    if (b) return b;
    return g('Move her to the farrowing pen', 'Move her, then ' + low + ' Mark as moved.', ['markMoved']);
  }
  if (!fw.farrowed) {
    if (s.today < due) return g('Her due date', 'She is due on ' + short(due) + ' (Day 114). Let’s skip ahead to that day.', [], { act: ['fwSkip', 'due'], actLabel: 'Skip to ' + short(due) });
    const b = onBreed('gestation', 'In Gestation');
    if (b) return b;
    return g('She is farrowing', 'Today is her due date. When she has given birth, ' + low + ' Farrowed.', ['farrowed']);
  }
  if (!fw.weaned) {
    const wean = addDays(fw.farrowed.date, WEAN_DAYS);
    const b = onBreed('after', 'After Farrowing');
    if (b) return b;
    if (s.today < wean) return g('After Farrowing', 'She is nursing 11 piglets. Weaning is planned 30 days after farrowing (' + short(wean) + '). Let’s skip ahead.', [], { act: ['fwSkip', 'wean'], actLabel: 'Skip to ' + short(wean) });
    return g('Wean her piglets', 'Day 30 — wean today. ' + tap + ' Record weaning.', ['weanBtn']);
  }
  return g('The cycle is complete', 'Her piglets are weaned and she is Open again, ready for her next breeding. Her next cycle starts with Record Breeding.', [], { back: true, backLabel: 'Back to summary' });
}
// The Dashboard's Today tiles.
function dashTilesOf(late, dueToday, toFarrow) {
  return [['Late', '#B91C1C', late, 'none late'], ['Due today', '#92400E', dueToday, ''], ['To farrow in 7 days', '#525252', toFarrow, ''], ['Heat checks this week', '#525252', 0, 'none late'], ['High-risk sows', '#525252', 0, '—'], ['Care due this week', '#525252', 0, 'none late']]
    .map(([label, color, n, sub]) => ({ label, n: String(n), sub, labelStyle: 'display: block; font-size: 12px; font-weight: 600; color: ' + color }));
}
// Pen rows, Farrowed, After Farrowing card, the windows and the Dashboard.
function fwVM(S, F, act, lit, GLOW) {
  const L = {}, A = {};
  const br = S.br;
  const fw = S.fw || {};
  const put = (k, style, onClick) => { L[k] = style + (lit(k) ? GLOW : ''); A[k] = onClick; };
  const out = { L, A, fx: {} };
  if (!br) { out.fx = { dashRows: [], dashSome: false, dashNone: true, dashTiles: dashTilesOf(0, 0, 0) }; return out; }
  const due = dueOf(S);
  const clean = addDays(due, -10), move = addDays(due, -7);
  const sm = (ready) => 'flex-shrink: 0; padding: 4px 10px; border-radius: 8px; font: 600 12px ' + F + '; cursor: pointer; ' + (ready ? 'border: 1px solid #059669; background: #FFFFFF; color: #047857; ' : 'border: 1px solid #E5E5E5; background: #FFFFFF; color: #A3A3A3; ');
  put('markCleaned', sm(S.today >= clean), act('markCleaned'));
  put('markMoved', sm(S.today >= move), act('markMoved'));
  const inFw = S.side === 'farrow';
  put('farrowed', 'width: 100%; margin-top: 12px; padding: 10px 16px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ', inFw ? act('openFarrow') : act('info', 'Farrowed opens the Farrowing Result. Practice it in Parts → Farrowing & weaning.'));
  if (S.fw) A.careDone = act('careDone', 'Deworming');
  A.lost = S.scenario === 'lost' ? act('openLost') : act('info', 'Use this only if she loses the pregnancy. Practice it in Other situations → Pregnancy lost.');
  L.lost = 'display: block; margin: 8px auto 0; padding: 4px 8px; border: none; border-radius: 8px; background: transparent; color: #737373; font: 400 12px ' + F + '; cursor: pointer; ' + (lit('lost') ? GLOW : '');
  const inDays = (d) => { const n = diffDays(S.today, d); return n > 1 ? 'in ' + n + ' days' : n === 1 ? 'tomorrow' : 'today'; };
  const fx = {
    cleanTitle: 'Pen cleaning', cleanDone: Boolean(fw.cleaned), cleanTodo: !fw.cleaned,
    cleanText: fw.cleaned ? 'Cleaned ' + short(fw.cleaned) : S.today >= clean ? 'Clean her pen today' : 'Clean her pen ' + short(clean) + ' · ' + inDays(clean),
    moveDone: Boolean(fw.moved), moveTodo: !fw.moved,
    moveText: fw.moved ? 'Moved ' + short(fw.moved) : S.today >= move ? 'Move her today' : 'Move her ' + short(move) + ' · ' + inDays(move),
    rowStyle: (done) => '',
  };
  fx.cleanRow = 'display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; ' + (fw.cleaned ? 'border: 1px solid #A7F3D0; background: #ECFDF5' : 'border: 1px solid #F5F5F5');
  fx.moveRow = 'display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; ' + (fw.moved ? 'border: 1px solid #A7F3D0; background: #ECFDF5' : 'border: 1px solid #F5F5F5');
  delete fx.rowStyle;
  // After Farrowing card.
  const far = fw.farrowed;
  const showAfter = S.view === 'after' && br.status === 'farrowed' && Boolean(far);
  if (far) {
    const wean = addDays(far.date, WEAN_DAYS);
    const day = diffDays(far.date, S.today);
    const left = diffDays(S.today, wean);
    const pct = Math.min(100, Math.round((day / WEAN_DAYS) * 100));
    const tone = left <= 0 ? ['#F59E0B', '#FDE68A', '#FFFBEB', '#B45309'] : ['#EC4899', '#FBCFE8', '#FDF2F8', '#BE185D'];
    Object.assign(fx, {
      afLeftOn: left > 0, afToday: left <= 0, afLeft: String(left), afWeanOn: 'Wean ' + short(wean), afDay: 'Day ' + day + ' of ' + WEAN_DAYS + ' · nursing', afPct: pct + '%',
      afBox: 'border-radius: 12px; padding: 12px; border: 1px solid ' + tone[1] + '; background: ' + tone[2], afBig: 'margin: 0; color: ' + tone[3],
      afBar: 'height: 100%; border-radius: 999px; background: ' + tone[0] + '; width: ' + pct + '%', afStrip: 'position: absolute; left: 0; right: 0; top: 0; height: 4px; background: ' + tone[0],
      afLitter: far.alive + ' born alive · farrowed ' + short(far.date), afBy: S.team && S.team.farrow ? 'Maria Santos' : 'You', afByMaria: Boolean(S.team && S.team.farrow),
      afEarlyOn: left > 0, afEarly: 'Early — her weaning day is ' + short(wean) + '.',
    });
    put('weanBtn', 'width: 100%; padding: 10px 16px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ', act('openWean'));
    A.weanEarly = act('openWean');
    L.weanEarly = 'width: 100%; padding: 8px 0; border: none; border-radius: 10px; background: transparent; color: #737373; font: 500 13px ' + F + '; cursor: pointer; ' + (lit('weanEarly') ? GLOW : '');
  }
  fx.showAfter = showAfter;
  if (S.modal === 'penBack') {
    fx.pbSub = S.sow.id + ' · weaned today · she leaves the farrowing pen';
    fx.pbOpts = [['3', 'Pen 3', 'her pen before farrowing'], ['1', 'Pen 1', ''], ['2', 'Pen 2', '']].map(([v, l, note]) => { const r = radio(S.backPen === v); return { ...r, label: l, note, onClick: act('penBackPick', v), style: 'display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px; font: 500 14px ' + F + '; cursor: pointer; ' + (S.backPen === v ? 'border: 1px solid #10B981; background: #ECFDF5; color: #047857; ' : 'border: 1px solid #E5E5E5; background: #FFFFFF; color: #404040; ') + (lit('penBack:' + v) ? GLOW : '') }; });
    put('penBackYes', 'flex: 1; padding: 10px 16px; border: none; border-radius: 12px; background: ' + (S.backPen ? '#059669' : '#6EE7B7') + '; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ', act('penBackYes'));
  }
  if (S.modal === 'sold') {
    fx.sdSub = S.sow.id + '’s litter · 10 weaned on ' + short(fw.weaned || S.today);
    fx.sdDate = fmt(S.today);
    fx.sdCount = S.soldCount || 'Click to fill in';
    put('soldCount', 'width: 100%; padding: 12px 16px; border-radius: 12px; font: 500 14px ' + F + '; text-align: left; cursor: pointer; border: 1px solid #D4D4D4; background: #FFFFFF; color: ' + (S.soldCount ? '#171717' : '#A3A3A3') + '; ', act('soldCount'));
    put('soldYes', 'flex: 1; padding: 10px 16px; border: none; border-radius: 12px; background: ' + (S.soldCount ? '#059669' : '#6EE7B7') + '; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ', act('soldYes'));
  }
  // Farrowing Result window.
  if (S.modal === 'farrowRes' || S.modal === 'farrowAsk') {
    const f = S.fr || {};
    const box = (v, first) => 'width: 100%; display: flex; align-items: center; height: 46px; box-sizing: border-box; padding: 0 14px; border-radius: 12px; font: 400 15px ' + F + '; text-align: left; cursor: pointer; ' + (f.tried && !f.filled ? 'border: 1px solid #FCA5A5; ' : 'border: 1px solid #D4D4D4; ') + 'background: #FFFFFF; color: ' + (f.filled ? '#171717' : '#A3A3A3') + '; ' + (first && lit('frFill') ? GLOW : '');
    Object.assign(fx, {
      frSowLine: 'bred ' + short(br.date) + ' · Day ' + diffDays(br.date, S.today) + ' · due ' + short(due), frDate: fmt(S.today),
      frBoxes: [['Total Born', LITTER.total], ['Born Alive', LITTER.alive], ['Stillborn', LITTER.still], ['Mummified', LITTER.mumm]].map(([label, v], i) => ({ label, v: f.filled ? String(v) : '0', style: box(v, i === 0), onClick: act('frFill') })),
      frSum: f.filled ? '11 alive + 1 stillborn + 0 mummified = 12 total' : 'Fill in her litter', frErr: Boolean(f.tried && !f.filled),
      frTickOn: Boolean(f.tick), frTickBox: 'display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 18px; height: 18px; box-sizing: border-box; border-radius: 5px; color: #FFFFFF; ' + (f.tick ? 'background: #059669; border: 1px solid #059669' : 'background: #FFFFFF; border: 1px solid #D4D4D4'),
    });
    put('frFill', '', act('frFill'));
    put('frTick', 'width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; text-align: left; font-family: ' + F + '; cursor: pointer; ' + (f.tick ? 'border: 1px solid #A7F3D0; background: #ECFDF5; ' : 'border: 1px solid #E5E5E5; background: #FFFFFF; '), act('frTick'));
    put('frSave', 'width: 100%; padding: 13px 0; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ', act('frSave'));
  }
  // The small "are you sure?" windows (move her / save farrowing).
  if (S.modal === 'penAsk' || S.modal === 'farrowAsk') {
    const pen = S.modal === 'penAsk';
    Object.assign(fx, {
      askTitle: pen ? 'Mark as moved to farrowing pen?' : 'Save farrowing for ' + S.sow.id + '?',
      askBody: pen ? S.sow.id + ' will be marked as moved today (' + fmt(S.today) + '). This also marks “Transfer to Farrowing Pen” as done on the Vaccination & Care page and the Calendar.' : 'Farrowed ' + fmt(S.today) + ' · 12 born · 11 alive.',
      askYes: pen ? 'Mark as moved' : 'Save Farrowing Result', askPen: pen, askFarrow: !pen,
      idHead: { ear_tag: 'Check her ear tag', ear_notch: 'Check her ear notches', name: 'Check that it’s her' }[S.sow.idType] || 'Check that it’s really her',
      idBig: S.sow.id, idSmall: ['Landrace', 'Pen ' + S.sow.pen].join(' · '),
      barLeft: 'Bred ' + fmt(br.date) + ' · Day ' + diffDays(br.date, S.today), barRight: 'Due ' + fmt(due),
      barWin: 'position: absolute; top: -2px; bottom: -2px; border-radius: 4px; background: rgba(5,150,105,0.2); left: ' + (111 / 125) * 100 + '%; width: ' + (6 / 125) * 100 + '%',
      barFill: 'position: absolute; top: 0; bottom: 0; left: 0; border-radius: 999px; background: #059669; width: ' + Math.min(100, (diffDays(br.date, S.today) / 125) * 100) + '%',
    });
    const yesK = pen ? 'penYes' : 'frYes';
    put(yesK, 'flex: 1; padding: 12px 0; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ', act(yesK));
    fx.askYesStyle = L[yesK]; fx.askOnYes = A[yesK];
    fx.askOnNo = pen ? act('close') : act('frBack');
  }
  // Weaning window.
  if (S.modal === 'wean') Object.assign(fx, litterVM(S, F, act, lit, GLOW, put));
  if (S.modal === 'rebreedAsk') {
    fx.raTitle = 'Breed ' + S.sow.id + ' again?';
    fx.raBody = br.lostReason === 'returned-to-heat' ? 'Her pregnancy was marked lost. She’s in heat now, so she can be bred today.' : 'Her pregnancy was marked lost. Breed her when she shows heat signs.';
    put('askRebreed', 'width: 100%; padding: 12px 0; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ', act('askRebreed'));
    put('askNotYet', 'width: 100%; padding: 12px 0; border: 1px solid #D4D4D4; border-radius: 12px; background: #FFFFFF; color: #404040; font: 600 14px ' + F + '; cursor: pointer; ', act('askNotYet'));
    put('askCull', 'width: 100%; padding: 12px 0; border: 1px solid #FECACA; border-radius: 12px; background: #FFFFFF; color: #B91C1C; font: 600 14px ' + F + '; cursor: pointer; ', act('askCull'));
  }
  // Pregnancy lost window.
  if (S.modal === 'lost') {
    const r = S.lostReason;
    fx.lostTitle = 'Pregnancy lost — ' + S.sow.id;
    fx.lostDate = fmt(S.today);
    fx.lostErr = Boolean(S.lostTried && !r);
    fx.lostOpts = LOST_REASONS.map(([v, l]) => ({ label: l, onClick: act('lostReason', v), style: 'width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; text-align: left; font: 500 14px ' + F + '; cursor: pointer; ' + (r === v ? 'border: 1px solid #FCA5A5; background: #FEF2F2; color: #991B1B; ' : 'border: 1px solid #E5E5E5; background: #FFFFFF; color: #404040; ') + (lit('lostOpt:' + v) ? GLOW : ''), ring: 'display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 16px; height: 16px; box-sizing: border-box; border-radius: 999px; border: 2px solid ' + (r === v ? '#DC2626' : '#D4D4D4'), dot: r === v ? 'width: 8px; height: 8px; border-radius: 999px; background: #DC2626' : 'display: none' }));
    LOST_REASONS.forEach(([v]) => { A['lostOpt:' + v] = act('lostReason', v); });
    put('lostYes', 'flex: 1; padding: 12px 0; border: none; border-radius: 12px; background: #DC2626; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ', act('lostYes'));
  }
  // Dashboard: what's due today, during Farrowing & weaning.
  const rows = [];
  if (S.side === 'farrow' && br.status !== 'weaned') {
    const late = (d) => S.today > d;
    if (!fw.cleaned && S.today >= clean) rows.push(['Clean Farrowing Pen', 'Care', 'gestation', clean]);
    if (!(fw.done || []).includes('Deworming') && S.today >= clean) rows.push(['Deworming', 'Care', 'care', clean]);
    if (!fw.moved && S.today >= move) rows.push(['Transfer to Farrowing Pen', 'Care', 'gestation', move]);
    if (!far && S.today >= due) rows.push(['Due to farrow today', 'Breeding', 'gestation', due]);
    if (far && S.today >= addDays(far.date, WEAN_DAYS)) rows.push(['Weaning due — Day ' + diffDays(far.date, S.today), 'Breeding', 'after', addDays(far.date, WEAN_DAYS)]);
    fx.dashRows = rows.map(([what, area, go, d], i) => ({
      what, area, onClick: act('dashGo', go), late: late(d), when: late(d) ? 'Late since ' + short(d) : 'Today',
      style: 'display: grid; grid-template-columns: 22% 34% 18% 12% 14%; align-items: center; width: 100%; padding: 10px 0; border: none; border-top: 1px solid #F5F5F5; background: #FFFFFF; text-align: left; font: 400 14px ' + F + '; cursor: pointer; ' + (i === 0 && lit('dashRow0') ? GLOW + 'border-radius: 10px; ' : ''),
      areaStyle: 'justify-self: start; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; ' + (area === 'Care' ? 'background: #F0FDF4; color: #15803D' : 'background: #FDF2F8; color: #9D174D'),
      whenStyle: 'justify-self: start; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; ' + (late(d) ? 'background: #FEF2F2; color: #B91C1C' : 'background: #FFFBEB; color: #92400E'),
    }));
    if (rows.length) A.dashRow0 = act('dashGo', rows[0][2]);
  } else fx.dashRows = [];
  fx.dashSome = fx.dashRows.length > 0;
  fx.dashNone = !fx.dashSome;
  const dueToday = fx.dashRows.filter((r) => !r.late).length;
  const toFarrow = br.status === 'gestation' && diffDays(S.today, due) <= 7 && diffDays(S.today, due) >= 0 ? 1 : 0;
  fx.dashTiles = dashTilesOf(fx.dashRows.length - dueToday, dueToday, toFarrow);
  out.fx = fx;
  return out;
}

// A thin pulsing ring (the receipt's next step).
const GLOW_SM = 'box-shadow: 0 0 0 2px #FFFFFF, 0 0 0 4px #10B981; animation: glowSm 1.4s ease-in-out infinite; ';
// ---- Your team: invite a caretaker and give her work (Caretaker page, "Who will do it?") ----
const MARIA = { name: 'Maria Santos', email: 'maria@example.com', initials: 'MS' };
// Day 0: sow 105 just bred, no caretaker yet.
function teamStart(s) {
  const sow = s.sow || { id: '105', idType: 'ear_tag', breed: 'Landrace', pen: '3', registered: START };
  const boar = s.boar || { id: '201', idType: 'ear_tag', breed: 'Duroc', pen: '2', registered: START };
  return {
    ...simStart('dash'), sow, boar, br: { date: START, first: START, attempt: 1, status: 'pending', checks: [] },
    side: 'team', team: { invited: false, joined: false, heat: false, farrow: false, care: [], check: null },
    covered: s.covered || {}, parts: s.parts, mainSnap: s.mainSnap || null,
  };
}
// Sow 105's planned care before farrowing (what Give My Task lists under Planned care).
function teamCareItems(S) {
  if (!S.br || S.br.status !== 'gestation' || !S.careApplied) return [];
  const due = addDays(S.br.date, GESTATION);
  const sec = CARE_SECTIONS.before;
  return sec.rec.map(([col, kind, name], i) => ({ i, name, kind, date: addDays(due, sec.cols[col][2]) }));
}
function teamAct(s, n, type, arg, ok) {
  const t = s.team || {};
  const setT = (patch) => ({ ...(s.team || {}), ...patch });
  switch (type) {
    case 'team': return teamStart(s);
    case 'openInvite': return { ...n, modal: 'invite', inviteTyped: false, inviteTried: false };
    case 'typeEmail': return { ...n, inviteTyped: true, inviteTried: false };
    case 'sendInvite':
      if (!s.inviteTyped) return { ...n, inviteTried: true };
      return { ...n, modal: null, team: setT({ invited: true, invitedAt: s.today }), toast: ok('Invitation sent to ' + MARIA.email), flash: 'invite' };
    case 'teamJoin': return { ...n, team: setT({ joined: true, joinedAt: s.today }), flash: 'joined' };
    case 'openHeatGive': return { ...n, modal: 'heatGive', who: '', whoTried: false };
    case 'openFarrowGive': return { ...n, modal: 'farrowGive', who: t.farrow ? 'maria' : '', whoTried: false };
    case 'openPlanCheck': return { ...n, modal: 'planCheck', who: '', planWhen: 3 };
    case 'who': return { ...n, who: arg, whoTried: false };
    case 'planWhen': return { ...n, planWhen: arg };
    case 'heatGiveYes':
      if (!s.who) return { ...n, whoTried: true };
      return { ...n, modal: null, team: setT({ heat: true }), toast: ok('Heat check task created.') };
    case 'teamSkip': {
      const d38 = addDays(s.br.date, 38);
      const checks = [{ day: 18, result: 'no-heat', method: 'back-pressure', by: MARIA.name }, { day: 38, result: 'no-heat', method: 'back-pressure', by: MARIA.name }];
      return { ...n, today: d38, page: 'breed', view: 'gestation', viewPicked: false, careApplied: true, br: { ...s.br, checks, status: 'gestation', confirmed: d38 } };
    }
    case 'farrowSave':
      if (s.who !== 'maria') return { ...n, modal: null, team: setT({ farrow: false }) };
      return { ...n, modal: null, team: setT({ farrow: true }), toast: ok(MARIA.name + ' can now record ' + s.sow.id + '’s farrowing') };
    case 'openGive': return { ...n, modal: 'give', givePick: [], giveTried: false };
    case 'givePick': { const p = s.givePick || []; return { ...n, givePick: p.includes(arg) ? p.filter((x) => x !== arg) : [...p, arg], giveTried: false }; }
    case 'giveYes': {
      const p = s.givePick || [];
      if (!p.length) return { ...n, giveTried: true };
      return { ...n, modal: null, team: setT({ care: [...(t.care || []), ...p] }), toast: ok(p.length > 1 ? p.length + ' tasks assigned' : 'Task assigned'), flash: 'given' };
    }
    case 'planSave': {
      const date = addDays(s.today, s.planWhen || 3);
      const toMaria = s.who === 'maria';
      return { ...n, modal: null, healthPlanned: true, team: setT({ check: toMaria ? { date } : null }), teamCheckMine: toMaria ? null : date, toast: ok('Next check planned.') };
    }
    default: return null;
  }
}
// The helper card while practicing the team.
function teamGuide(s, phone, g, tap) {
  const t = s.team;
  const low = tap.toLowerCase();
  const navTo = (page, row, label) => (phone && !s.drawer ? g('Open the menu', tap + ' the menu ☰ at the top left.', ['menu']) : g('Go to ' + label, tap + ' ' + label + (phone ? '.' : ' in the menu.'), [phone ? 'row' + row : 'nav:' + page]));
  const pickMaria = (body) => g('Pick Maria', body, ['whoMaria']);
  if (!t.invited) {
    if (s.modal === 'invite') return !s.inviteTyped ? g('Type her email', tap + ' the email box. The practice types ' + MARIA.email + ' for you.', ['inviteEmail']) : g('Send the invitation', tap + ' Send Invitation. In this practice nothing is really sent.', ['sendInvite']);
    if (s.page !== 'team') return navTo('team', 6, 'Caretaker');
    return g('Invite your caretaker', 'Caretakers use the phone app to do farm work: heat checks, care, farrowing. ' + tap + ' Invite Caretaker.', ['inviteBtn']);
  }
  if (!t.joined) return g('Her invitation is pending', 'In real use, Maria opens the invitation on her phone and joins your farm. Then she shows under Team Members. Let’s skip ahead.', [], { act: ['teamJoin'], actLabel: 'Skip: Maria joins' });
  if (!t.heat) {
    if (s.modal === 'heatGive') return !s.who ? pickMaria('Pick who will check her. The due date is the start of her 1st heat check window.') : g('Give it to Maria', tap + ' Give to caretaker. It goes on Maria’s task list on her phone.', ['heatGiveYes']);
    if (s.page !== 'breed') return navTo('breed', 0, 'Breeding & Farrowing');
    if (s.view !== 'awaiting') return g('Open Awaiting Check', tap + ' the Awaiting Check tab.', ['view:awaiting']);
    return g('1 of 4 · Heat check', 'Maria joined. Sow ' + s.sow.id + ' needs her heat checks. Under “Who will check her for heat?”, ' + low + ' Give to caretaker.', ['giveHeat']);
  }
  if (s.br.status !== 'gestation') return g('Maria checks her', 'Maria is reminded on Day 18 and Day 38 and records each check on her phone. Let’s skip ahead: no heat both times, and you confirmed her pregnant.', [], { act: ['teamSkip'], actLabel: 'Skip to Day 38' });
  if (!t.farrow) {
    if (s.modal === 'farrowGive') return s.who !== 'maria' ? pickMaria('Pick Maria Santos instead of Me (Owner).') : g('Save it', tap + ' Save. Maria gets the farrowing reminders and can record it.', ['farrowSave']);
    if (s.page !== 'breed') return navTo('breed', 0, 'Breeding & Farrowing');
    if (s.view !== 'gestation') return g('Open In Gestation', tap + ' the In Gestation tab.', ['view:gestation']);
    return g('2 of 4 · Farrowing', 'She is pregnant. Under “Farrows her”, ' + low + ' Give to caretaker.', ['giveFarrow']);
  }
  if (!t.care.length) {
    if (s.modal === 'give') return !(s.givePick || []).length ? g('Pick her care', 'This is sow ' + s.sow.id + '’s planned care. Pick one or more.', ['giveItem']) : g('Give it to Maria', tap + ' Give to ' + MARIA.name + '.', ['giveYes']);
    if (s.page !== 'team') return navTo('team', 6, 'Caretaker');
    return g('3 of 4 · Vaccination & Care', 'On Maria’s card, ' + low + ' Give My Task. It lists your own work: tasks, planned care and heat checks.', ['giveTask']);
  }
  if (!t.check) {
    if (s.modal === 'planCheck') return s.who !== 'maria' ? pickMaria('Pick when, then pick who will do it: Maria Santos.') : g('Save it', tap + ' Save.', ['planSave']);
    if (s.page !== 'health') return navTo('health', 4, 'Health Assessment');
    return g('4 of 4 · Health Assessment', 'Under “Next check”, ' + low + ' ' + (s.healthPlanned ? 'Change' : 'Plan check') + '.', ['planCheck']);
  }
  return g('Maria has her work', 'Her heat checks, the farrowing, her care and her next health check are on Maria’s phone. You follow her progress on the Caretaker page.', [], { back: true, backLabel: 'Back to summary' });
}
// Caretaker page, the "Who will do it?" boxes and the windows.
function teamVM(S, F, act, lit, GLOW) {
  const t = S.team || {};
  const L = {}, A = {};
  const sowId = S.sow ? S.sow.id : '105';
  const BTN = 'display: flex; align-items: center; justify-content: center; gap: 6px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ';
  const OUT = 'display: flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid #D4D4D4; border-radius: 12px; background: #FFFFFF; color: #404040; font: 600 14px ' + F + '; cursor: pointer; ';
  const put = (k, style, onClick) => { L[k] = style + (lit(k) ? GLOW : ''); A[k] = onClick; };
  put('inviteBtn', BTN + 'padding: 8px 14px; font-size: 13px; ', act('openInvite'));
  put('inviteEmail', 'width: 100%; box-sizing: border-box; display: flex; align-items: center; padding: 12px 16px; border-radius: 12px; background: #FFFFFF; font: 400 14px ' + F + '; text-align: left; cursor: text; ' + (S.inviteTried ? 'border: 1px solid #FCA5A5; ' : 'border: 1px solid #D4D4D4; ') + (S.inviteTyped ? 'color: #171717; ' : 'color: #A3A3A3; '), act('typeEmail'));
  put('sendInvite', BTN + 'width: 100%; padding: 13px 0; ', act('sendInvite'));
  put('giveTask', OUT + 'padding: 7px 12px; font-size: 13px; border-radius: 10px; ', act('openGive'));
  put('giveYes', BTN + 'width: 100%; padding: 13px 0; ', act('giveYes'));
  put('heatGiveYes', BTN + 'flex: 1; padding: 12px 0; ', act('heatGiveYes'));
  put('farrowSave', BTN + 'flex: 1; padding: 12px 0; ', act('farrowSave'));
  put('planSave', BTN + 'flex: 1; padding: 12px 0; ', act('planSave'));
  // The "who" boxes: white = yours, green = given to a caretaker.
  const whoBox = (given, k, onClick, top) => {
    put(k, 'flex-shrink: 0; display: flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 8px; font: 600 12px ' + F + '; cursor: pointer; ' + (given ? 'border: 1px solid #D4D4D4; background: #FFFFFF; color: #404040; ' : 'border: 1px solid #059669; background: #059669; color: #FFFFFF; '), onClick);
    return 'margin-top: ' + top + 'px; border-radius: 12px; padding: 10px 14px; ' + (given ? 'border: 1px solid #A7F3D0; background: #ECFDF5' : 'border: 1px solid #E5E5E5; background: #FFFFFF');
  };
  const heatBox = whoBox(t.heat, 'giveHeat', t.joined ? act('openHeatGive') : act('info', 'In the app, this gives her heat check to a caretaker. Invite one first on the Caretaker page.'), 8);
  const farrowBox = whoBox(t.farrow, 'giveFarrow', act('openFarrowGive'), 12);
  // "Who will do it?" (WhoPicker): radio, avatar, name.
  const who = S.who || '';
  const whoRows = (withMe) => [...(withMe ? [['', 'Me (Owner)', true]] : []), ['maria', MARIA.name, false]].map(([id, name, me]) => ({
    name, me, ct: !me, on: who === id, onClick: act('who', id),
    style: 'width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 12px; text-align: left; font: ' + (who === id ? '600' : '500') + ' 14px ' + F + '; cursor: pointer; ' + (who === id ? 'border: 1px solid #A7F3D0; background: #ECFDF5; color: #065F46; ' : 'border: 1px solid #E5E5E5; background: #FFFFFF; color: #262626; ') + (id === 'maria' && lit('whoMaria') ? GLOW : ''),
    ring: 'display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 16px; height: 16px; box-sizing: border-box; border-radius: 999px; border: 2px solid ' + (who === id ? '#059669' : '#D4D4D4'),
    dot: who === id ? 'width: 8px; height: 8px; border-radius: 999px; background: #059669' : 'display: none',
  }));
  if (lit('whoMaria')) A.whoMaria = act('who', 'maria');
  // Give My Task: planned care not given yet.
  const given = t.care || [];
  const items = teamCareItems(S).filter((it) => !given.includes(it.i));
  const pick = S.givePick || [];
  const giveItems = items.map((it, k) => ({
    title: it.name, when: fmt(it.date) + ' · Vaccination & Care', sow: sowId, on: pick.includes(it.i), onClick: act('givePick', it.i),
    style: 'width: 100%; display: flex; align-items: flex-start; gap: 12px; padding: 12px; border-radius: 12px; text-align: left; font-family: ' + F + '; cursor: pointer; ' + (pick.includes(it.i) ? 'border: 1px solid #10B981; background: #ECFDF5; ' : 'border: 1px solid #E5E5E5; background: #FFFFFF; ') + (k === 0 && lit('giveItem') ? GLOW : ''),
    box: 'margin-top: 2px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 16px; height: 16px; box-sizing: border-box; border-radius: 4px; color: #FFFFFF; ' + (pick.includes(it.i) ? 'background: #059669; border: 1px solid #059669' : 'background: #FFFFFF; border: 1px solid #D4D4D4'),
  }));
  if (items.length) A.giveItem = act('givePick', items[0].i);
  // Maria's tasks (her card): heat check, planned care, next health check.
  const open = [];
  const done = [];
  if (t.heat) {
    const first = addDays(S.br.first || S.br.date, 18);
    if (S.br.status === 'gestation') done.push({ title: 'Heat check - ' + sowId, at: S.br.confirmed });
    else open.push({ title: 'Heat check - ' + sowId, date: first });
  }
  teamCareItems(S).filter((it) => given.includes(it.i)).forEach((it) => open.push({ title: it.name, date: it.date }));
  if (t.check) open.push({ title: 'Health Assessment - ' + sowId, date: t.check.date });
  open.sort((a, b) => a.date.localeCompare(b.date));
  const tile = (n, label, idle, text) => ({ n: String(n), label, style: 'flex: 1; min-width: 0; padding: 8px 10px; border-radius: 10px; border: 1px solid ' + idle[0] + '; background: ' + idle[1], text: 'margin: 0; font-size: 18px; font-weight: 700; color: ' + text, sub: 'margin: 2px 0 0; font-size: 11px; font-weight: 500; opacity: 0.8; color: ' + text });
  const plan = [[1, 'Tomorrow'], [3, 'In 3 days'], [7, 'In 7 days']].map(([d, l]) => ({
    label: l, onClick: act('planWhen', d),
    style: 'padding: 8px 12px; border-radius: 999px; font: 500 13px ' + F + '; cursor: pointer; ' + ((S.planWhen || 3) === d ? 'border: 1px solid #059669; background: #ECFDF5; color: #065F46' : 'border: 1px solid #E5E5E5; background: #FFFFFF; color: #404040'),
  }));
  const tm = {
    invited: Boolean(t.invited), joined: Boolean(t.joined), pending: Boolean(t.invited && !t.joined), nothing: !(t.invited && !t.joined),
    noTeam: !t.joined, maria: MARIA, invitedLine: 'Invited ' + fmt(t.invitedAt || S.today), joinedLine: MARIA.email + ' · Joined ' + fmt(t.joinedAt || S.today),
    pendingStyle: 'border-radius: 16px; border: 1px solid #FDE68A; background: #FFFFFF; padding: 16px; box-shadow: 0 1px 2px rgba(0,0,0,0.05)' + (S.flash === 'invite' ? ', 0 0 0 2px #FFFFFF, 0 0 0 4px #F59E0B' : ''),
    cardStyle: 'position: relative; display: flex; flex-direction: column; border-radius: 16px; border: 1px solid #E5E5E5; background: #FFFFFF; overflow: hidden; box-shadow: 0 1px 2px rgba(0,0,0,0.05)' + (S.flash === 'joined' || S.flash === 'given' ? ', 0 0 0 2px #FFFFFF, 0 0 0 4px #10B981' : ''),
    activity: t.joined, noActivity: !t.joined,
    tiles: [tile(0, 'Due Today', ['#FDE68A', '#FFFBEB'], '#B45309'), tile(0, 'Overdue', ['#FECACA', '#FEF2F2'], '#B91C1C'), tile(open.length, 'Upcoming', ['#E5E5E5', '#FFFFFF'], '#404040'), tile(done.length, 'Completed', ['#A7F3D0', '#ECFDF5'], '#047857')],
    hasNext: open.length > 0, noNext: !open.length, nextTitle: open.length ? open[0].title : '', nextDate: open.length ? fmt(open[0].date) : '',
    hasLast: done.length > 0, noLast: !done.length, lastTitle: done.length ? done[0].title : '', lastDate: done.length ? fmt(done[0].at) + ', 8:00 AM' : '',
    email: S.inviteTyped ? MARIA.email : 'name@example.com', emailErr: Boolean(S.inviteTried), emailErrText: 'Caretaker email is required.',
    // Who will check her for heat? / Farrows her
    heatName: t.heat ? MARIA.name : 'You', heatNote: t.heat ? 'It’s on ' + MARIA.name + '’s task list' : 'It’s on your task list — any caretaker can also record it',
    heatBtn: t.heat ? 'Change' : 'Give to caretaker', heatGive: !t.heat, heatChange: Boolean(t.heat), heatBox,
    farrowOn: Boolean(t.joined) && Boolean(S.br) && S.br.status === 'gestation',
    farrowName: t.farrow ? MARIA.name : 'You', farrowNote: t.farrow ? MARIA.name + ' gets the farrowing reminders' : 'You get the farrowing reminders',
    farrowBtn: t.farrow ? 'Change' : 'Give to caretaker', farrowGive: !t.farrow, farrowChange: Boolean(t.farrow), farrowBox,
    whoNoMe: whoRows(false), whoMe: whoRows(true), whoErr: Boolean(S.whoTried), heatDue: fmt(addDays(S.br ? S.br.date : START, 18)),
    giveItems, giveCount: String(items.length), giveBtn: 'Give to ' + MARIA.name + ' (' + pick.length + ')', giveErr: Boolean(S.giveTried), giveEmpty: !items.length, giveSome: items.length > 0,
    plan, sow: sowId,
    // The Health card's Next check, once planned.
    checkNext: t.check ? fmt(t.check.date) + ', 8:00 AM · ' + MARIA.name : S.teamCheckMine ? fmt(S.teamCheckMine) + ', 8:00 AM · You' : '',
    checkNote: t.check ? 'It’s on ' + MARIA.name + '’s task list' : 'It’s on your task list',
  };
  A.planCheck = act('openPlanCheck');
  A.newTask = act('info', 'New Task makes a new task for Maria. In this practice, use Give My Task.');
  A.details = act('info', 'View details shows all of Maria’s tasks. In this practice, use Give My Task.');
  A.resend = act('info', 'Resend sends the invitation again. Not needed in this practice.');
  A.cancelInvite = act('info', 'Cancel takes the invitation back. Not needed in this practice.');
  return { tm, L, A };
}

// ---- The helper card: what to do next, and what glows ----
function simGuide(s, phone) {
  const tap = phone ? 'Tap' : 'Click';
  const sit = s.scenario ? SITUATIONS.find((x) => x.key === s.scenario) : null;
  const g = (title, body, lits, extra) => ({ title, body, lits: lits || [], tag: sit ? sit.tag : '', ...extra });
  if (sit && situationDone(s)) {
    const END = {
      notPreg: 'She showed heat, so she was marked not pregnant and bred again. Her heat checks start over as Attempt 2.',
      litterLost: 'You recorded that all her piglets died. Her litter has ended and she is Open again, ready to be bred.',
      lost: 'She was marked as lost and moved to Needs Rebreeding. This pregnancy stays in her history as failed — breed her again when she is in heat.',
      normal: 'No warning signs: her card says “No follow-up needed”. Nothing else to do.',
      monitor: 'You recorded what was done and planned a recheck in 3 days. Her card shows the follow-up.',
      attention: 'You called the vet and planned a recheck for tomorrow. Her card shows the follow-up.',
      scan: 'The scan said pregnant, so you confirmed her. She is In Gestation and her due date is set.',
      sold: 'She went back to Pen 3 and her 10 piglets were sold. Their care plans are closed, and she is Open for her next breeding.',
    };
    return g('Situation done', END[sit.key], [], { back: true, backLabel: 'Back to summary' });
  }
  if (sit && sit.key === 'litterLost') {
    if (s.modal === 'wean') return s.weanReason !== 'died' ? g('What happened?', 'Pick “All died”. The date is today.', ['weanOpt:died']) : !s.weanWhy ? g('Why? (optional)', 'You can say why they died. Pick “Crushed”.', ['weanWhy:crushed']) : g('Save it', tap + ' Save. Her piglets are done and she is Open again.', ['weanYes']);
    if (s.page !== 'breed') return phone && !s.drawer ? g('Open the menu', tap + ' the menu ☰ at the top left.', ['menu']) : g('Go to Breeding & Farrowing', tap + ' Breeding & Farrowing' + (phone ? '.' : ' in the menu.'), [phone ? 'row0' : 'nav:breed']);
    if (s.view !== 'after') return g('Open After Farrowing', tap + ' the After Farrowing tab.', ['view:after']);
    return g('Her piglets were lost', 'Day 9 of nursing. When all her piglets die, you record it from her card. ' + tap + ' Record weaning. The early warning is fine.', ['weanBtn']);
  }
  if (sit && sit.key === 'lost') {
    if (s.modal === 'rebreedAsk') return g('What’s next?', 'The app asks what to do now. She isn’t in heat yet, so ' + tap.toLowerCase() + ' Not yet. She waits in Needs Rebreeding.', ['askNotYet']);
    if (s.modal === 'lost') return !s.lostReason ? g('What happened?', 'Pick “She aborted”. The date is today.', ['lostOpt:aborted']) : g('Mark it', tap + ' Mark as lost. She moves to Needs Rebreeding.', ['lostYes']);
    if (s.page !== 'breed') return phone && !s.drawer ? g('Open the menu', tap + ' the menu ☰ at the top left.', ['menu']) : g('Go to Breeding & Farrowing', tap + ' Breeding & Farrowing' + (phone ? '.' : ' in the menu.'), [phone ? 'row0' : 'nav:breed']);
    if (s.view !== 'gestation') return g('Open In Gestation', tap + ' the In Gestation tab.', ['view:gestation']);
    return g('Pregnancy lost', 'Sometimes a pregnant sow loses her litter. At the bottom of her card, ' + tap.toLowerCase() + ' “Pregnancy lost?”.', ['lost']);
  }
  if (sit && sit.key === 'scan') {
    const scanned = (s.heat.method || '').split('+').includes('scan');
    if (s.modal === 'heat') return !scanned ? g('She was scanned', 'Under “How did you check?”, pick Ultrasound scan. It is picked on its own.', ['heatMethod:scan']) : !s.heat.result ? g('What did the scan show?', 'Pick “Scan: she is pregnant”.', ['heatOpt:no-heat']) : g('Save it', tap + ' Save check.', ['saveHeat']);
    if (s.modal === 'confirm') return g('Confirm it', tap + ' Confirm Pregnant. She moves to In Gestation.', ['confirmYes']);
    if (s.page !== 'breed') return g('Go to Breeding & Farrowing', tap + ' Breeding & Farrowing in the menu.', ['nav:breed']);
    if (s.view !== 'awaiting') return g('Open Awaiting Check', tap + ' the Awaiting Check tab.', ['view:awaiting']);
    if (!s.br.checks.length) return g('Day 28: she was scanned', 'Some farms scan instead of watching for heat. Record it like a heat check: ' + tap.toLowerCase() + ' Record heat check.', ['heat']);
    return g('The scan says pregnant', 'You can confirm her now. ' + tap + ' Confirm Pregnant.', ['confirm']);
  }
  if (sit && sit.key === 'sold') {
    if (s.modal === 'wean') return !s.weanReason ? g('Wean her piglets', 'They are 30 days old today. Pick “Weaned”.', ['weanOpt:weaned']) : !s.weanCount ? g('How many were weaned?', tap + ' the box: 10 of her 11 piglets were weaned.', ['weanCount']) : g('Save it', tap + ' Save.', ['weanYes']);
    if (s.modal === 'penBack') return !s.backPen ? g('Back to her pen', 'She leaves the farrowing pen. Pick Pen 3, the pen she came from.', ['penBack:3']) : g('Save it', tap + ' Save. Her pen changes on her card.', ['penBackYes']);
    if (s.modal === 'sold') return !s.soldCount ? g('How many were sold?', tap + ' the box: all 10 weaned piglets were sold.', ['soldCount']) : g('Save it', tap + ' Save.', ['soldYes']);
    if (s.br.status === 'weaned' && s.today === s.fw.weaned) return g('Two weeks later', 'The weaned piglets grow, then you sell them. Let’s skip ahead.', [], { act: ['soldSkip'], actLabel: 'Skip 15 days' });
    if (s.br.status === 'weaned') return g('Piglets sold', 'In the app, her weaned litter has a Piglets sold button. Try it here.', [], { act: ['openSold'], actLabel: 'Piglets sold' });
    if (s.page !== 'breed') return g('Go to Breeding & Farrowing', tap + ' Breeding & Farrowing in the menu.', ['nav:breed']);
    if (s.view !== 'after') return g('Open After Farrowing', tap + ' the After Farrowing tab.', ['view:after']);
    return g('Day 30: weaning day', 'Her piglets are 30 days old. ' + tap + ' Record weaning.', ['weanBtn']);
  }
  if (sit && sit.key === 'notPreg' && s.modal === 'heat' && !s.heat.result) return g('This time, she is in heat', 'Pick “Yes, she is in heat” to see what happens when the breeding didn’t take.', ['heatOpt:heat']);
  if (sit && sit.risk && s.modal === 'assess' && s.assess && !s.assess.done) {
    const want = TARGET[sit.key];
    const q = ASSESS_QS.find((qq) => (qq.multi ? !(Array.isArray(s.assess[qq.key]) && s.assess[qq.key].length === 0) : s.assess[qq.key] !== want[qq.key]));
    if (q) {
      const label = q.multi ? 'None' : q.opts.find(([v]) => v === want[q.key])[1];
      return g(sit.title, 'For “' + q.label + '”, pick “' + label + '”.' + (sit.key === 'normal' ? ' A healthy sow.' : q.key === 'appetite' ? ' This is the sign that changes her result.' : ''), ['opt:' + q.key + ':' + (q.multi ? 'none' : want[q.key])]);
    }
    return g(sit.title, 'Look at the Risk Result, then ' + tap.toLowerCase() + ' Submit Assessment.', ['submitAssess']);
  }
  if (s.modal === 'assess' && s.assess && s.assess.done && s.assess.done.risk !== 'low') {
    const fu = s.assess.done.fu;
    const want = sit ? FOLLOW_WANT[sit.key] : null;
    if (!fu.saved) {
      if (!fu.picks.length) return g('What was done?', (want ? 'Pick “' + want + '”' : 'Pick what you did') + ', then ' + tap.toLowerCase() + ' Save.', want ? ['fu:' + want] : ['fuPick']);
      return g('Save what was done', tap + ' Save. Her card will show the action.', ['fuSave']);
    }
    if (!fu.scheduled) return g('Plan her next check', (s.assess.done.risk === 'high' ? 'For Needs Attention the app suggests Tomorrow.' : 'For Needs Monitoring the app suggests In 3 days.') + ' ' + tap + ' Schedule.', ['fuSchedule']);
    return g('Her result is handled', tap + ' Done.', ['assessDone']);
  }
  if (s.side === 'team') return teamGuide(s, phone, g, tap);
  if (s.side === 'farrow') return fwGuide(s, phone, g, tap);
  if (s.side === 'care') {
    const tab = s.careTab || 'before';
    const skip = { back: true, backLabel: 'Skip to summary' };
    if (s.modal === 'applyAsk') return g('Apply the schedule', 'The app adds the recommended items to her plan. ' + tap + ' Apply Schedule.', ['applyYes']);
    if (s.modal === 'recModal') return g('Add one by one', 'Each “+ Add” plans just that one. Or close this and ' + tap.toLowerCase() + ' Apply all to add them all at once.', []);
    const planned = (k) => careAddedOf(s, k).length > 0;
    const choose = (k) => {
      const left = CARE_SECTIONS[k].rec.length - careAddedOf(s, k).length;
      return tap + ' Apply all to add all ' + left + ' at once, or Recommended to pick them one by one.';
    };
    if (!planned('before')) {
      if (tab !== 'before') return g('Start with Before Farrowing', tap + ' the Before Farrowing tab.', ['careTab:before']);
      return g('1 of 3 · Before farrowing', 'Pen cleaning and the move are already planned for you. Now her vaccines and medicine: ' + choose('before'), ['applyAll', 'recView']);
    }
    if (!planned('after')) {
      if (tab !== 'after') return g('2 of 3 · After farrowing', 'Next, her care after she gives birth. ' + tap + ' the After Farrowing tab.', ['careTab:after'], skip);
      return g('2 of 3 · After farrowing', 'These wait for farrowing — they get their dates when she gives birth. Weaning is already planned. ' + choose('after'), ['applyAll', 'recView'], skip);
    }
    if (!planned('piglets')) {
      if (tab !== 'piglets') return g('3 of 3 · Piglets', 'Last, her piglets’ care. ' + tap + ' the Piglets tab.', ['careTab:piglets'], skip);
      return g('3 of 3 · Piglets', 'Teeth cutting, iron, vaccines and more — dated from the day they are born. ' + choose('piglets'), ['applyAll', 'recView'], skip);
    }
    return g('Her care is planned', 'Before farrowing, after farrowing and her piglets all have care planned. You can add more any time. On each day the app reminds you — then you mark it done.', [], { back: true });
  }
  if (s.side === 'health') {
    if (s.modal === 'assess') {
      if (s.assess.done) return g('Her result', 'The app shows the result and what to do next. ' + tap + ' Done.', ['assessDone']);
      if (assessResult(s.assess).complete) return g('Submit it', 'All questions are answered. Check the Risk Result, then ' + tap.toLowerCase() + ' Submit Assessment.', ['submitAssess']);
      const q = ASSESS_QS.find((qq) => (qq.multi ? s.assess[qq.key] === null : s.assess[qq.key] === ''));
      const n = ASSESS_QS.indexOf(q) + 1;
      return g('Question ' + n + ' of 7 · ' + q.label, 'Pick what you see. ' + (q.multi ? 'You can pick more than one, or “None”.' : 'Pick “Normal” when all is well.'), ['optq:' + q.key]);
    }
    if (s.page !== 'health') return phone && !s.drawer ? g('Open the menu', tap + ' the menu ☰, then Health Assessment.', ['menu']) : g('Go to Health Assessment', tap + ' Health Assessment' + (phone ? '.' : ' in the menu.'), [phone ? 'row4' : 'nav:health']);
    if (sit && sit.risk && s.assessed && s.assessed.risk !== sit.risk) return g('That gave a different result', 'Her result was ' + RISK[s.assessed.risk].label + '. To practice ' + RISK[sit.risk].label + ', ' + tap.toLowerCase() + ' Reassess and pick the answers the helper shows.', ['startAssess']);
    if (s.healthDone && !sit) return g('Her health is checked', 'Her card shows the result and when she was last assessed.', [], { back: true });
    return g(sit ? sit.title : 'Check her health', tap + ' ' + (s.assessed ? 'Reassess' : 'Start Assessment') + ' to check her now.', ['startAssess']);
  }
  const navTo = (page, row, label) => (phone && !s.drawer ? g('Open the menu', tap + ' the menu ☰ at the top left.', ['menu']) : g('Go to ' + label, tap + ' ' + label + (phone ? '.' : ' in the menu.'), [phone ? 'row' + row : 'nav:' + page]));
  if (s.modal === 'sow' || s.modal === 'boar') {
    const her = s.modal === 'sow' ? 'her' : 'him';
    const hers = s.modal === 'sow' ? 'her' : 'his';
    if (!s.form.idType) return g('How do you know ' + her + '?', 'Pick how you tell ' + her + ' apart: Ear tag, Ear notch or Name or looks. The ID box opens after you choose.', ['idType']);
    return g('Fill in ' + hers + ' details', 'The practice filled in the rest. Weight and notes are optional. ' + tap + ' ' + (s.modal === 'sow' ? 'Register Sow' : 'Add Boar') + '.', ['submitReg']);
  }
  if (s.modal === 'breed') {
    if (s.bf.open) return g('Pick from the list', tap + ' ' + (s.bf.open === 'sow' ? 'your sow' : 'your boar') + '.', ['bfOption']);
    if (!s.bf.sow) return g('Pick the sow', tap + ' Select Sow and choose her.', ['bfSow']);
    if (!s.bf.boar) return g('Pick the boar', tap + ' Select Boar and choose him. The breeding date is today.', ['bfBoar']);
    return g('Record it', 'The app works out her due date. ' + tap + ' Record Breeding.', ['submitBreed']);
  }
  if (s.modal === 'heat') {
    if (!s.heat.result) return g('Is she in heat?', 'Pick what you saw. “No signs of heat” moves her toward pregnancy. “Yes, she is in heat” shows what happens when she needs rebreeding.', ['heatResult']);
    if (!s.heat.method) return g('How did you check?', 'Pick how you checked her.', ['heatMethod']);
    return g('Save the check', 'Read “What this means”, then ' + tap.toLowerCase() + ' Save check.', ['saveHeat']);
  }
  if (s.modal === 'confirm') return g('The app asks first', 'It tells you her due date. ' + tap + ' Confirm Pregnant.', ['confirmYes']);
  if (s.modal === 'notPreg') return g('Mark her not pregnant', 'She moves to Needs Rebreeding so you can breed her again. ' + tap + ' Not pregnant.', ['npYes']);
  if (s.modal === 'rebreed') return g('Breed her again', 'Today is her new breeding date. The guide shows she is in her heat window. ' + tap + ' Confirm Rebreed.', ['rebreedYes']);
  if (!s.sow) {
    if (s.page !== 'sows') return navTo('sows', 1, 'Sows & Boars');
    if (s.sowsTab !== 'sows') return g('Open the Sows tab', tap + ' Sows.', ['sowsTabSows']);
    return g('Add your first sow', tap + ' Register Sow.', ['regSow']);
  }
  if (!s.boar) {
    if (s.page !== 'sows') return navTo('sows', 1, 'Sows & Boars');
    if (s.sowsTab !== 'boars') return g('Now add a boar', 'Your sow is saved. A breeding needs a boar too. ' + tap + ' the Boars tab.', ['boarsTab']);
    return g('Add your boar', tap + ' ' + (phone ? 'Add Boar' : 'Register Boar') + '.', ['regBoar']);
  }
  if (!s.br) {
    if (s.page !== 'breed') return navTo('breed', 0, 'Breeding & Farrowing');
    return g('Record a breeding', 'You have a sow and a boar. ' + tap + ' Record Breeding.', ['recBreed']);
  }
  const br = s.br;
  if (br.status === 'gestation') return g('She is pregnant!', 'She moved to In Gestation. Her pen cleaning, her move to the farrowing pen and weaning are planned for you.', [], { done: true });
  if (s.page !== 'breed') return navTo('breed', 0, 'Breeding & Farrowing');
  if (br.status === 'unsuccessful') {
    if (s.view !== 'rebreed') return g('Open Needs Rebreeding', tap + ' the Needs Rebreeding tab.', ['view:rebreed']);
    return g('She needs rebreeding', 'Her breeding didn’t take. She is in heat now, so breed her again. ' + tap + ' Rebreed Sow.', ['rebreed']);
  }
  if (s.view !== 'awaiting') return g('Open Awaiting Check', tap + ' the Awaiting Check tab.', ['view:awaiting']);
  const c = checkStatus(br, s.today);
  const again = br.attempt > 1 ? ' (attempt ' + br.attempt + ')' : '';
  if (c.phase === 'before-first') return g('She is in Awaiting Check' + again, 'In real use, the app reminds you on ' + short(c.windows.first.from) + ' to check her for heat. Let’s skip ahead to that day (Day 18).', [], { skip: 18, skipLabel: 'Skip to Day 18' });
  if (c.phase === 'first-due' || c.phase === 'second-due') return g(c.phase === 'first-due' ? 'Check her for heat' : 'Check her again', 'The app reminds you. Check her, then ' + tap.toLowerCase() + ' Record heat check.', ['heat']);
  if (c.phase === 'waiting-second') return g('Good sign', 'No heat at the 1st check, so she is likely pregnant. The 2nd heat check (' + short(c.windows.second.from) + ' – ' + short(c.windows.second.to) + ') makes it sure. Let’s skip ahead to ' + short(c.windows.second.from) + ' (Day 38).', [], { skip: 38, skipLabel: 'Skip to Day 38' });
  if (c.phase === 'no-return') return g('Confirm she is pregnant', 'No heat at both checks. ' + tap + ' Confirm Pregnant.', ['confirm']);
  if (c.phase === 'heat-seen') return g('She showed heat', 'The breeding didn’t take. ' + tap + ' Not pregnant.', ['notPregnant']);
  return g('Check her for heat', tap + ' Record heat check.', ['heat']);
}

// ===== Screens shared by Web and Phone (font F differs) =====
// Record Breeding: Select Sow / Select Boar.
function breedFormVM(S, F, lit, GLOW, act) {
  const sel = (on, open) => 'width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; border-radius: 12px; background: #FFFFFF; font: 400 14px ' + F + '; text-align: left; cursor: pointer; border: 1px solid ' + (open ? '#10B981' : S.bf.tried && !on ? '#F87171' : '#D4D4D4') + '; ';
  const opt = 'width: 100%; display: block; padding: 10px 16px; border: none; border-top: 1px solid #F5F5F5; background: #FFFFFF; font: 400 14px ' + F + '; text-align: left; cursor: pointer; ';
  const sowName = S.sow ? S.sow.id + ' - Landrace' : '';
  const boarName = S.boar ? S.boar.id + ' — Duroc' : '';
  return {
    L: {
      bfSow: sel(S.bf.sow, S.bf.open === 'sow') + (lit('bfSow') ? GLOW : ''), bfBoar: sel(S.bf.boar, S.bf.open === 'boar') + (lit('bfBoar') ? GLOW : ''),
      bfOptSow: opt + (lit('bfOption') ? GLOW : ''), bfOptBoar: opt + (lit('bfOption') ? GLOW : ''),
    },
    A: { bfSow: act('bfOpen', 'sow'), bfBoar: act('bfOpen', 'boar'), bfOptSow: act('bfPick', 'sow'), bfOptBoar: act('bfPick', 'boar') },
    bfv: {
      sowText: S.bf.sow ? sowName : 'Choose a sow', boarText: S.bf.boar ? boarName : 'Choose a boar',
      sowTextStyle: 'color: ' + (S.bf.sow ? '#171717' : '#A3A3A3'), boarTextStyle: 'color: ' + (S.bf.boar ? '#171717' : '#A3A3A3'),
      sowOpen: S.bf.open === 'sow', boarOpen: S.bf.open === 'boar',
      sowPlaceholder: 'Choose a sow', boarPlaceholder: 'Choose a boar', sowOption: sowName, boarOption: boarName,
      sowErr: S.bf.tried && !S.bf.sow, boarErr: S.bf.tried && !S.bf.boar,
    },
  };
}

// Vaccination & Care: Before Farrowing / After Farrowing / Piglets
// (lib/vaccinationTimeline.ts SOW_COLS, PIGLET_COLS, RECOMMENDED schedules).
const CARE_SECTIONS = {
  before: {
    title: 'Before Farrowing', waiting: false,
    bands: [['Before Farrowing', 5, '#EFF6FF', '#1D4ED8'], ['Farrowing', 1, '#FFFBEB', '#B45309']],
    cols: [['4 weeks', 'before', -28], ['3 weeks', 'before', -21], ['2 weeks', 'before', -14], ['10 days', 'before', -10], ['7 days', 'before', -7], ['Farrowing', 'day', 0]],
    auto: [[3, 'practice', 'Clean Farrowing Pen'], [4, 'practice', 'Transfer to Farrowing Pen']],
    rec: [[0, 'vaccine', 'E. coli Vaccine'], [1, 'vaccine', 'Mycoplasma Vaccine'], [2, 'vaccine', 'Mycoplasma E. coli Vaccine'], [3, 'medication', 'Deworming'], [5, 'medication', 'Antibiotic Injection']],
  },
  after: {
    title: 'After Farrowing', waiting: true,
    bands: [['After Farrowing', 5, '#F0FDFA', '#0F766E']],
    cols: [['1 week', 'after', 7], ['2 weeks', 'after', 14], ['4 weeks', 'after', 28], ['30 days', 'after', 30], ['Days 31–35', 'after', 33]],
    auto: [[3, 'practice', 'Weaning']],
    rec: [[0, 'vaccine', 'Mycoplasma Vaccine'], [1, 'vaccine', 'Parvo/Lepto Vaccine'], [2, 'vaccine', 'Hog Cholera Vaccine'], [3, 'medication', 'Deworming'], [4, 'practice', 'Flushing']],
  },
  piglets: {
    title: 'Piglets', waiting: true,
    bands: [['Birth', 1, '#FDF2F8', '#BE185D'], ['Early · Day 0–10', 3, '#FFF7ED', '#C2410C'], ['Mid · Day 14–21', 2, '#F0F9FF', '#0369A1'], ['Late · Day 24+', 4, '#ECFDF5', '#047857']],
    cols: [['Birth', 'Day 0', 0], ['Day 3', '', 3], ['Day 7', 'Week 1', 7], ['Day 10', '', 10], ['Day 14', 'Week 2', 14], ['Day 21', 'Week 3', 21], ['Day 24', '', 24], ['Day 28', 'Week 4', 28], ['Day 30', '', 30], ['Day 37', 'Week 5', 37]],
    auto: [],
    rec: [[0, 'practice', 'Teeth Cutting'], [0, 'practice', 'Tail Docking'], [1, 'medication', 'Iron Injection'], [2, 'vaccine', 'Mycoplasma Vaccine'], [3, 'medication', 'Iron Injection'], [4, 'practice', 'Castration'], [5, 'vaccine', 'PRRS Vaccine'], [5, 'vaccine', 'PCV Vaccine'], [6, 'vaccine', 'PRDC Vaccine'], [7, 'vaccine', 'Hog Cholera Vaccine'], [9, 'medication', 'Deworming']],
  },
};
const careAppliedOf = (S, key) => (key === 'before' ? S.careApplied : key === 'after' ? S.careAppliedAfter : S.careAppliedPig);
const CARE_FLAG = { before: 'careApplied', after: 'careAppliedAfter', piglets: 'careAppliedPig' };
const careAddedOf = (S, key) => (careAppliedOf(S, key) ? CARE_SECTIONS[key].rec.map((_, i) => i) : ((S.careAdded || {})[key] || []));
function careVM(S, due, today, F, act, lit, GLOW) {
  const key = S.careTab || 'before';
  const sec = CARE_SECTIONS[key];
  const applied = careAppliedOf(S, key);
  const CAT = { vaccine: 'Vaccine', medication: 'Medication', practice: 'Practice' };
  const added = careAddedOf(S, key);
  const items = [...sec.auto.map((a) => [...a, true]), ...sec.rec.filter((_, i) => added.includes(i)).map((r) => [...r, false])];
  const left = sec.rec.length - added.length;
  const n = sec.cols.length;
  const cols = sec.cols.map(([title, sub, off], i) => {
    const last = i === n - 1;
    const farrowDay = key === 'before' && off === 0;
    const cards = items.filter((it) => it[0] === i).map(([, cat, name, auto]) => {
      const fwS = key === 'before' ? S.fw : null;
      const dd = addDays(due, off);
      const doneC = Boolean(fwS) && ((!farrowDay && fwS.doneBefore && dd < fwS.doneBefore) || (fwS.done || []).includes(name) || (name === 'Clean Farrowing Pen' && fwS.cleaned) || (name === 'Transfer to Farrowing Pen' && fwS.moved));
      const dueC = Boolean(fwS) && !farrowDay && !auto && !doneC && dd <= today;
      const waits = (sec.waiting || farrowDay) && !doneC;
      return {
        canDone: dueC, onClick: dueC ? act('careDone', name) : act('info', 'In the app, a card opens its actions: Mark Done (on its day), Give to caretaker, Edit and Delete.'),
        doneBtn: 'margin-top: 10px; display: flex; justify-content: center; padding: 7px 0; border-radius: 10px; background: #059669; color: #FFFFFF; font-size: 13px; font-weight: 600; ' + (lit && lit('careDone') ? GLOW : ''),
        ...(doneC ? { done: true } : {}), ...(dueC ? { due: true } : {}),
        cat: CAT[cat], name, vaccine: cat === 'vaccine', medication: cat === 'medication', practice: cat === 'practice', waits: farrowDay,
        status: doneC ? '✓ Done ' + short(name === 'Clean Farrowing Pen' && fwS.cleaned ? fwS.cleaned : name === 'Transfer to Farrowing Pen' && fwS.moved ? fwS.moved : dd) : dueC ? (dd === today ? 'Due today' : 'Late') : waits ? 'Waits for farrowing' : 'Planned · in ' + diffDays(today, dd) + ' days',
        statusStyle: 'display: block; margin-top: 4px; font-size: 13px; ' + (doneC ? 'font-weight: 600; color: #047857' : dueC ? 'font-weight: 600; color: #B45309' : waits ? 'font-weight: 500; color: #DB2777' : 'color: #737373'),
        by: auto ? 'Planned automatically' : 'Added by you',
        style: 'width: 100%; display: block; padding: 12px 14px; border-radius: 16px; text-align: left; font-family: ' + F + '; cursor: pointer; ' + (waits ? 'border: 1px solid #FBCFE8; background: #FDF2F8; ' : 'border: 1px solid #E5E5E5; background: #FFFFFF; ') + (S.flash === 'care' && !auto ? 'box-shadow: 0 0 0 2px #FFFFFF, 0 0 0 4px #10B981; ' : ''),
      };
    });
    return {
      title, sub, date: farrowDay ? 'When she farrows' : sec.waiting ? 'Waits for farrowing' : fmt(addDays(due, off)),
      exp: farrowDay ? 'Expected ' + fmt(due) : '', expStyle: farrowDay ? 'margin: 2px 0 0; font-size: 12px; color: #C2410C' : 'display: none',
      head: 'padding: 14px 8px; text-align: center; border-bottom: 1px solid #E5E5E5; ' + (last ? '' : 'border-right: 1px solid #F5F5F5; '),
      body: 'display: flex; flex-direction: column; gap: 8px; min-height: 300px; padding: 14px 12px; ' + (last ? '' : 'border-right: 1px solid #F5F5F5; '),
      cards,
    };
  });
  const tabs = ['before', 'after', 'piglets'].map((k) => {
    const s = CARE_SECTIONS[k];
    const on = k === key;
    return {
      label: s.title, now: !s.waiting, waiting: s.waiting, onClick: act('set', { careTab: k }),
      style: 'flex: 1; display: flex; align-items: center; justify-content: center; gap: 10px; padding: 10px 6px; border: none; border-radius: 10px; font: 500 16px ' + F + '; cursor: pointer; ' + (on ? 'background: #FFFFFF; color: #171717; box-shadow: 0 1px 2px rgba(0,0,0,0.06); ' : 'background: transparent; color: #525252; ') + (lit && lit('careTab:' + k) ? GLOW : ''),
    };
  });
  return {
    tabs, cols, bands: sec.bands.map(([label, span, bg, color]) => ({ label: label.toUpperCase(), style: 'grid-column: span ' + span + '; padding: 14px 0; background: ' + bg + '; border-bottom: 1px solid #E5E5E5; text-align: center; font-size: 12px; font-weight: 600; letter-spacing: 2px; color: ' + color })),
    gridStyle: 'display: grid; grid-template-columns: repeat(' + n + ', minmax(' + (n > 6 ? '170px' : '0') + ', 1fr))' + (n > 6 ? '; width: ' + n * 170 + 'px' : ''),
    badge: sec.waiting ? 'Waits for farrowing' : 'Now',
    badgeStyle: 'padding: 3px 10px; border-radius: 999px; font-size: 13px; font-weight: 600; ' + (sec.waiting ? 'background: #FCE7F3; color: #BE185D' : 'background: #D1FAE5; color: #047857'),
    summary: items.length + ' planned · ' + cols.reduce((n2, c2) => n2 + c2.cards.filter((x) => x.done).length, 0) + ' done', recCount: String(left), canApply: left > 0,
    recOpen: S.modal === 'recModal', recHint: key === 'piglets' ? 'Suggested vaccinations, medications, and practices for this litter.' : 'Suggested vaccinations, medications, and practices for this cycle.',
    recGroups: (() => {
      let start = 0;
      return sec.bands.map(([label, span]) => {
        const from = start; start += span;
        const rows = sec.rec.map((r, i) => ({ r, i })).filter(({ r, i }) => r[0] >= from && r[0] < from + span && !added.includes(i)).map(({ r, i }) => {
          const [title, sub] = sec.cols[r[0]];
          return { timing: (title + ' ' + sub).trim(), name: r[2], vaccine: r[1] === 'vaccine', medication: r[1] === 'medication', practice: r[1] === 'practice', onAdd: act('recAdd', i) };
        });
        return { label, rows, on: rows.length > 0 };
      }).filter((g) => g.on);
    })(),
    note: sec.waiting ? 'These get their dates when she farrows. You can plan them now.' : '', noteOn: sec.waiting,
  };
}

// Health Assessment window (HealthAssessmentModal / health_assessment_sheet).
function assessVM(S, F, act, lit, GLOW, stageLine, expected) {
  const a = S.assess;
  if (!a) return { qs: [] };
  const res = a.done || assessResult(a);
  const r = RISK[res.risk];
  let n = 0;
  const qs = ASSESS_QS.map((q) => {
    n += 1;
    const missing = a.tried && (q.multi ? a[q.key] === null : a[q.key] === '');
    const chip = (on, label, onClick, multi, val) => ({
      label, onClick,
      style: 'display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-radius: 12px; font: 500 15px ' + F + '; text-align: left; cursor: pointer; ' + (on ? 'border: 2px solid #059669; background: #ECFDF5; color: #065F46; ' : 'border: 2px solid ' + (missing ? '#FCA5A5' : '#E5E5E5') + '; background: #FFFFFF; color: #404040; ') + (lit('opt:' + q.key + ':' + val) || lit('optq:' + q.key) ? GLOW : ''),
      box: 'display: flex; align-items: center; justify-content: center; width: 16px; height: 16px; box-sizing: border-box; flex-shrink: 0; border-radius: ' + (multi ? '4px' : '999px') + '; border: 2px solid ' + (on ? '#059669; background: #059669' : '#D4D4D4'),
      dot: on ? 'width: 6px; height: 6px; border-radius: ' + (multi ? '2px' : '999px') + '; background: #FFFFFF' : 'display: none',
    });
    const opts = q.multi
      ? [chip(Array.isArray(a[q.key]) && a[q.key].length === 0, 'None', act('ansMulti', [q.key, 'none']), true, 'none'),
         ...q.opts.map(([v, l]) => chip((a[q.key] || []).includes(v), l, act('ansMulti', [q.key, v]), true, v))]
      : q.opts.map(([v, l]) => chip(a[q.key] === v, l, act('ans', [q.key, v]), false, v));
    return { n: String(n), label: q.label, hint: q.multi ? 'You can choose more than one' : 'Pick one', secOn: Boolean(q.sec), sec: q.sec || '', opts, err: missing };
  });
  const why = res.signs.length ? 'Based on: ' + res.signs.join(', ') : 'No warning signs were answered.';
  return {
    sub: (S.sow ? S.sow.id : '') + ' · ' + stageLine, stage: stageLine, expected, date: fmt(S.today), qs,
    form: !a.done, result: Boolean(a.done), preview: res.complete,
    low: res.risk === 'low', medium: res.risk === 'medium', high: res.risk === 'high', riskLabel: r.label,
    previewBox: 'display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 12px; border: 1px solid ' + r.border + '; background: ' + r.bg + '; color: ' + r.text,
    hasSigns: res.signs.length > 0, signsLine: res.signs.join(' · '),
    needStyle: 'margin: 8px 0 0; text-align: center; font-size: 12px; ' + (res.complete ? 'display: none' : a.tried ? 'font-weight: 500; color: #DC2626' : 'color: #A3A3A3'),
    head: 'margin: 0 20px 20px; padding: 20px; border-radius: 16px; background: ' + r.head,
    why, signs: res.signs.map((t) => ({ t })), noSigns: res.signs.length === 0,
    signsBox: 'display: flex; flex-wrap: wrap; gap: 6px; padding: 12px; border-radius: 12px; border: 1px solid ' + r.border + '; background: ' + r.bg,
    suggest: r.suggest,
    // Follow-up (Needs Monitoring / Needs Attention): what was done, and the next check.
    ...(() => {
      const fu = a.done && a.done.fu;
      if (!fu || res.risk === 'low') return { fuOn: false, fuPicks: [], fuWhen: [] };
      const pill = (on, l) => 'padding: 8px 12px; border-radius: 999px; font: 500 13px ' + F + '; cursor: pointer; ' + (on ? 'border: 1px solid #059669; background: #ECFDF5; color: #065F46; ' : 'border: 1px solid #E5E5E5; background: #FFFFFF; color: #404040; ') + (l ? GLOW : '');
      return {
        fuOn: true, fuNotSaved: !fu.saved, fuSaved: fu.saved, fuText: fu.picks.join(' · '),
        fuPicks: FOLLOW_PICKS.map((l) => ({ label: l, onClick: fu.saved ? undefined : act('fuPick', l), style: pill(fu.picks.includes(l), !fu.saved && (lit('fu:' + l) || lit('fuPick'))) })),
        fuWhen: [[1, 'Tomorrow'], [3, 'In 3 days'], [7, 'In 7 days']].map(([d, l]) => ({ label: l, onClick: fu.scheduled ? undefined : act('fuWhen', d), style: pill(fu.when === d, false) })),
        fuNotScheduled: !fu.scheduled, fuScheduled: fu.scheduled, fuWhenText: fmt(addDays(S.today, fu.when)) + ', 8:00 AM',
      };
    })(),
    L: {
      fuSave: 'padding: 8px 16px; border: none; border-radius: 10px; background: #059669; color: #FFFFFF; font: 600 13px ' + F + '; cursor: pointer; ' + (lit('fuSave') ? GLOW : ''),
      fuSchedule: 'padding: 8px 16px; border: none; border-radius: 10px; background: #059669; color: #FFFFFF; font: 600 13px ' + F + '; cursor: pointer; ' + (lit('fuSchedule') ? GLOW : ''),
      submitAssess: 'width: 100%; padding: 16px 0; border: none; border-radius: 12px; font: 600 16px ' + F + '; cursor: pointer; ' + (res.complete ? 'background: #059669; color: #FFFFFF; ' : 'background: #D4D4D4; color: #FFFFFF; ') + (lit('submitAssess') ? GLOW : ''),
      assessDone: 'padding: 14px 0; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 15px ' + F + '; cursor: pointer; ' + (lit('assessDone') ? GLOW : ''),
    },
  };
}

// The receipt: summary card, how it went, next steps, other situations.
function receiptVM(S, act, GLOW, F) {
  const br = S.br;
  if (!br || !S.sow) return { tiles: [], journey: [], sits: [] };
  const due = addDays(br.date, GESTATION);
  const day = diffDays(br.date, S.today);
  const steps = [];
  if (br.attempt > 1) steps.push(['Bred to boar ' + S.boar.id, short(br.first)], ['Heat seen · not pregnant', ''], ['Bred again · attempt ' + br.attempt, short(br.date)]);
  else steps.push(['Bred to boar ' + S.boar.id, short(br.date)]);
  (br.checks || []).forEach((c) => steps.push(['Day ' + c.day + ' heat check · no heat', short(addDays(br.date, c.day))]));
  if (br.confirmed) steps.push(['Pregnancy confirmed', short(br.confirmed)]);
  const next = !S.careDone ? 'care' : !S.healthDone ? 'health' : !S.fwDone ? 'farrow' : !S.teamDone ? 'team' : 'real';
  const btn = (on) => 'flex-shrink: 0; width: 142px; box-sizing: border-box; text-align: center; padding: 8px 10px; border-radius: 10px; font: 600 13px ' + F + '; white-space: nowrap; cursor: pointer; ' + (on ? 'border: 1px solid #059669; background: #059669; color: #FFFFFF; ' + GLOW_SM : 'border: 1px solid #D4D4D4; background: #FFFFFF; color: #404040; ');
  const ring = (done) => 'display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 22px; height: 22px; box-sizing: border-box; border-radius: 999px; ' + (done ? 'background: #10B981; color: #FFFFFF' : 'border: 2px solid #D4D4D4');
  const doneN = SITUATIONS.filter((x) => S.covered && S.covered[x.key]).length;
  return {
    tiles: [
      { label: 'Sow', value: S.sow.id, sub: 'Landrace · ' + ID_TEXT[S.sow.idType].short, sow: true },
      { label: 'Boar', value: S.boar.id, sub: 'Duroc', boar: true },
      { label: br.attempt > 1 ? 'Rebred on' : 'Bred on', value: fmt(br.date), sub: 'Attempt ' + br.attempt, cal: true },
      { label: 'Due to farrow', value: fmt(due), sub: (GESTATION - day) + ' days to go', due: true },
    ],
    journey: steps.map(([t, d], i) => {
      const last = i === steps.length - 1;
      return {
        t, d,
        dot: 'position: relative; z-index: 1; margin-top: 13px; width: 10px; height: 10px; box-sizing: border-box; border-radius: 999px; ' + (last ? 'background: #059669' : 'background: #FFFFFF; border: 2px solid #10B981'),
        line: steps.length < 2 ? 'display: none' : 'position: absolute; left: 5px; width: 2px; background: #D1FAE5; ' + (i === 0 ? 'top: 18px; bottom: 0' : last ? 'top: 0; height: 18px' : 'top: 0; bottom: 0'),
      };
    }),
    fwDone: Boolean(S.fwDone), fwTodo: !S.fwDone, fwBtn: btn(next === 'farrow'), fwRing: ring(S.fwDone),
    teamDone: Boolean(S.teamDone), teamTodo: !S.teamDone, teamBtn: btn(next === 'team'), teamRing: ring(S.teamDone),
    careDone: S.careDone, careTodo: !S.careDone, healthDone: S.healthDone, healthTodo: !S.healthDone,
    careBtn: btn(next === 'care'), healthBtn: btn(next === 'health'),
    careRing: ring(S.careDone), healthRing: ring(S.healthDone),
    realStyle: 'flex: 1; padding: 12px 8px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; white-space: nowrap; cursor: pointer; ' + (next === 'real' ? GLOW_SM : ''),
    sitCount: doneN + ' of ' + SITUATIONS.length + ' done',
    sits: SITUATIONS.map((x) => {
      const done = Boolean(S.covered && S.covered[x.key]);
      const dot = { litterLost: '#EC4899', lost: '#DC2626', notPreg: '#EF4444', normal: '#10B981', monitor: '#F59E0B', attention: '#DC2626', scan: '#10B981', sold: '#EC4899' }[x.key];
      const heatIcon = ['notPreg', 'lost', 'litterLost', 'scan', 'sold'].includes(x.key);
      return {
        title: x.title, desc: x.desc, done, todo: !done, heat: heatIcon, health: !heatIcon, onClick: act('scenario', x.key),
        dot: 'position: absolute; right: -2px; bottom: -2px; width: 10px; height: 10px; border-radius: 999px; border: 2px solid #FFFFFF; background: ' + dot,
        style: 'width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 12px; border: 1px solid #F5F5F5; background: ' + (done ? '#F0FDF4' : '#FFFFFF') + '; font-family: ' + F + '; text-align: left; cursor: pointer',
      };
    }),
  };
}

// Her Health card once she has a result.
function healthCardVM(S) {
  const done = S.assessed;
  if (!done) return {};
  const r = RISK[done.risk];
  return {
    chip: 'flex-shrink: 0; align-self: flex-start; display: flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; border: 1px solid ' + r.border + '; background: ' + r.bg + '; font-size: 12px; font-weight: 600; color: ' + r.text,
    chipDot: 'width: 8px; height: 8px; border-radius: 999px; background: ' + r.dot, chipText: r.short,
    last: fmt(done.date) + (done.date === S.today ? '  ✓ Done today' : ''),
    follow: 'margin-top: 8px; display: flex; align-items: center; gap: 6px; min-height: 28px; padding: 4px 10px; box-sizing: border-box; border-radius: 8px; font-size: 12px; font-weight: 500; ' + (done.risk === 'low' || done.actionSaved ? 'background: #ECFDF5; color: #047857' : 'background: #FFFBEB; color: #92400E'),
    ...(done.scheduled ? { next: fmt(done.recheck) + ', 8:00 AM · You', nextStyle: 'flex: 1; font-size: 14px; color: #171717', planLabel: 'Change', nextNote: 'It’s on your task list' } : {}),
    followText: done.risk === 'low' ? '✓ No follow-up needed' : done.actionSaved ? '✓ Action recorded: ' + done.action : '● No action recorded yet',
    signs: 'display: flex; align-items: center; gap: 8px; padding: 10px 16px; border-top: 1px solid ' + r.border + '; background: ' + r.bg + '; font-size: 12px; color: ' + r.text,
    signsDot: 'width: 8px; height: 8px; border-radius: 999px; background: ' + r.dot,
    signsText: done.signs.length ? (done.signs.length === 1 ? '1 sign: ' : done.signs.length + ' signs: ') + done.signs.slice(0, 2).join(' · ') : 'No warning signs',
    assessLabel: 'Reassess', fresh: false, again: true, none: '0',
    normal: done.risk === 'low' ? '1' : '0', mon: done.risk === 'medium' ? '1' : '0', att: done.risk === 'high' ? '1' : '0',
    viewBtn: 'flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 0; border: none; border-radius: 12px; background: #F5F5F5; color: #404040; font-size: 12px; font-weight: 600; cursor: pointer',
  };
}

// The Health card as in the app now (SowConditionPage card / phone
// condition_sow_card): stage line, one status badge, a coloured box only for
// a problem, the progress bar, Last check · Checked by · This cycle, the
// Next check box, then Reassess with two small square buttons.
const STAGE_LINE = {
  gest: ['#047857', '#10B981'], lact: ['#BE185D', '#EC4899'], await: ['#92400E', '#FBBF24'], open: ['#1D4ED8', '#3B82F6'],
};
function healthCard2(S, c) {
  const done = S.assessed;
  const r = done ? RISK[done.risk] : null;
  const [fg, dot] = STAGE_LINE[c.stage] || STAGE_LINE.open;
  const stageText = c.stage === 'gest' ? 'In Gestation · Day ' + c.gday : c.stage === 'await' ? 'Awaiting Check · Day ' + c.day : c.stage === 'lact' ? 'After Farrowing' : c.unsuccessful ? 'Needs rebreeding' : 'Open';
  const tab = c.stage === 'gest' ? 'gest' : c.stage === 'lact' ? 'lact' : c.stage === 'await' ? 'await' : 'open';
  const has = Boolean(S.sow);
  const n = (k) => (has && tab === k ? '1' : '0');
  const riskOn = (k, lvl) => Boolean(has && tab === k && done && done.risk === lvl);
  const badge = (bg, color) => 'display: inline-flex; min-width: 18px; box-sizing: border-box; align-items: center; justify-content: center; padding: 0 4px; border-radius: 999px; background: ' + bg + '; font-size: 10px; font-weight: 700; color: ' + color;
  const tabs = [['all', 'All', null], ['gest', 'In Gestation', '#10B981'], ['lact', 'After Farrowing', '#EC4899'], ['await', 'Awaiting Check', '#FBBF24'], ['open', 'Open', '#3B82F6']].map(([k, label, d], i) => ({
    label: label + ' (' + (k === 'all' ? (has ? '1' : '0') : n(k)) + ')',
    style: 'flex-shrink: 0; display: flex; align-items: center; gap: ' + (c.phone ? '6px' : '8px') + '; white-space: nowrap; padding: ' + (c.phone ? '10px 12px' : '8px 16px') + '; border-radius: ' + (c.phone ? '10px' : '8px') + '; ' + (i === 0 ? 'background: #FFFFFF; color: #171717; box-shadow: 0 1px 2px rgba(0,0,0,0.08)' : 'color: #737373'),
    dot: d ? 'width: 8px; height: 8px; border-radius: 999px; background: ' + d : 'display: none',
    hi: k !== 'all' && riskOn(k, 'high'), mid: k !== 'all' && riskOn(k, 'medium'),
    hiStyle: badge('#FEE2E2', '#B91C1C'), midStyle: badge('#FEF3C7', '#92400E'),
  }));
  // Her signs + what was done — only when there's a problem.
  const problem = Boolean(done && done.risk !== 'low');
  const nothingYet = problem && done.actionSaved && /^Nothing yet/.test(done.action || '');
  const signs = done ? done.signs || [] : [];
  // Progress: due date and week (In Gestation) or weaning and day (After Farrowing).
  const far = S.fw && S.fw.farrowed;
  const lday = far ? Math.max(0, diffDays(far.date, S.today)) : 0;
  const gp = Math.round((c.gday / GESTATION) * 100);
  const prog = c.stage === 'gest' && c.due ? { left: 'Due ' + fmt(c.due), right: 'Week ' + Math.max(1, Math.ceil(c.gday / 7)) + ' of 17 · ' + gp + '%', pct: gp, color: '#10B981' }
    : c.stage === 'lact' && far ? { left: 'Weaning ' + fmt(addDays(far.date, WEAN_DAYS)), right: 'Day ' + lday + ' of ' + WEAN_DAYS, pct: Math.min(100, Math.round((lday / WEAN_DAYS) * 100)), color: '#EC4899' } : null;
  const ago = done ? diffDays(done.date, S.today) : null;
  const lastVal = ago === null ? 'Never' : ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : ago + ' days ago';
  const lastColor = ago === null ? '#A3A3A3' : ago === 0 ? '#047857' : ago >= 7 ? '#B45309' : '#171717';
  const val = (on, color) => 'margin: 2px 0 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13.5px; font-weight: ' + (on ? 600 : 500) + '; color: ' + color;
  const sq = (on) => 'flex-shrink: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; ' + (c.phone ? 'width: 64px; height: 46px; ' : 'width: 40px; height: 40px; ') + 'box-sizing: border-box; padding: 0; border: 1px solid #E5E5E5; border-radius: 12px; ' + (on ? 'background: #FFFFFF; color: #525252; cursor: pointer' : 'background: #FAFAFA; color: #D4D4D4; cursor: not-allowed') + '; font: 600 9.5px ' + c.F;
  return {
    tabs, all: has ? '1' : '0', normal: done && done.risk === 'low' ? '1' : '0', mon: done && done.risk === 'medium' ? '1' : '0', att: done && done.risk === 'high' ? '1' : '0', none: has && !done ? '1' : '0',
    card: 'display: flex; flex-direction: column; overflow: hidden; border-radius: 16px; border: 1px solid #E5E5E5; background: #FFFFFF; box-shadow: 0 1px 2px rgba(0,0,0,0.05)' + (done && done.risk === 'high' ? ', inset 3px 0 0 #EF4444' : done && done.risk === 'medium' ? ', inset 3px 0 0 #F59E0B' : ''),
    stageText, stageStyle: 'display: inline-flex; align-items: center; gap: 6px; font-weight: 500; color: ' + fg, stageDot: 'width: 6px; height: 6px; border-radius: 999px; background: ' + dot,
    chip: 'flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; padding: 4px 10px; border-radius: 999px; border: 1px solid ' + (r ? r.border : '#E5E5E5') + '; background: ' + (r ? r.bg : '#FAFAFA') + '; font-size: 12px; font-weight: 600; color: ' + (r ? r.text : '#737373'),
    chipDot: 'width: 6px; height: 6px; border-radius: 999px; background: ' + (r ? r.dot : '#A3A3A3'), chipText: r ? r.short : 'Not Assessed',
    problem, box: problem ? 'display: flex; flex-direction: column; gap: 4px; padding: 8px 12px; border-radius: 12px; border: 1px solid ' + r.border + '; background: ' + r.bg + '; font-size: 12.5px' : '',
    hasSigns: problem && signs.length > 0, signsStyle: 'display: flex; align-items: center; gap: 8px; color: ' + (r ? r.text : '#737373'),
    signsBold: signs.length === 1 ? '1 sign:' : signs.length + ' signs:', signsRest: signs.slice(0, 2).join(' · ') + (signs.length > 2 ? ' · +' + (signs.length - 2) + ' more' : ''),
    actWait: Boolean(nothingYet), actDone: Boolean(problem && done.actionSaved && !nothingYet), actNone: Boolean(problem && !done.actionSaved),
    actText: done && done.action ? done.action : '',
    hasProg: Boolean(prog), progLeft: prog ? prog.left : '', progRight: prog ? prog.right : '', progBar: prog ? 'height: 100%; border-radius: 999px; background: ' + prog.color + '; width: ' + prog.pct + '%' : '',
    lastVal, lastStyle: val(done, lastColor), lastSub: done ? short(done.date) : ' ',
    byVal: done ? 'You' : '—', byStyle: val(done, done ? '#171717' : '#A3A3A3'), bySub: done ? 'Owner' : ' ',
    cycleVal: done ? '1 check' : 'No checks', cycleStyle: val(done, done ? '#171717' : '#A3A3A3'),
    dotStyle: done ? 'width: 6px; height: 6px; border-radius: 999px; background: ' + r.dot : 'display: none',
    viewSq: sq(Boolean(done)), histSq: sq(Boolean(done)),
    fresh: !done, again: Boolean(done), assessLabel: done ? 'Reassess' : 'Start Assessment',
  };
}
// The Next check box (WhoBox): white = mine, soft green with a person icon = given.
function nextCheckBox(given, value, note, planned, phone) {
  return {
    box: 'padding: 8px 12px; border-radius: 12px; border: 1px solid ' + (given ? '#6EE7B7' : '#E5E5E5') + '; background: ' + (given ? '#ECFDF5' : '#FFFFFF'),
    title: 'margin: 0; display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: ' + (given ? '#065F46' : '#525252'),
    given, value, valueStyle: 'flex: 1; min-width: 0; font-size: 14px; ' + (!planned ? 'font-weight: 400; color: #737373' : given ? 'font-weight: 600; color: #065F46' : 'font-weight: 600; color: #171717'),
    note, hasNote: Boolean(note), noteStyle: 'margin: 2px 0 0; font-size: 11px; color: ' + (given ? '#047857' : '#737373'),
    planLabel: planned ? 'Change' : 'Plan check', plusIcon: !planned, penIcon: Boolean(planned && phone),
  };
}

// Awaiting Check / Needs Rebreeding card as in the app now (PendingBreedingCard
// + PregnancyCheckPanel): every section always there, one line above the
// buttons, and on Needs Rebreeding her status line, bred line and heat days.
const LOST_LABEL = Object.fromEntries(LOST_REASONS);
function pcExtra(S, c, br, unsuccessful, hg) {
  if (!br) return {};
  const x = { editOn: !unsuccessful };
  if (c && !unsuccessful) {
    const first = ['before-first', 'first-due'].includes(c.phase);
    const w = first ? c.windows.first : c.windows.second;
    const reminder = !c.decided && c.reminder ? c.reminder : '';
    const confirmFrom = addDays(br.date, 18);
    const tooEarly = c.day < 18;
    const bottom = tooEarly ? ['You can decide from Day 18 (' + fmt(confirmFrom) + ').', '#B45309']
      : c.checks.length && c.suggestion === 'confirm' ? ['Checks done · you can confirm', '#737373']
      : c.checks.length && c.suggestion !== 'confirm' && ['waiting-second', 'second-due'].includes(c.phase) ? ['Next heat check ' + short(c.windows.second.from) + ' – ' + short(c.windows.second.to), '#737373'] : null;
    Object.assign(x, {
      noMeaning: !c.meaning, noneText: first ? 'No result yet — first heat check ' + short(w.from) + ' – ' + short(w.to) + '.' : 'No result yet — record her heat check (' + short(w.from) + ' – ' + short(w.to) + ').',
      noChecks: c.checks.length === 0, whoDone: c.decided,
      remBell: Boolean(reminder), remOff: !reminder, remText: reminder || 'No more heat check reminders',
      blockOn: Boolean(c.block && c.block.text && c.block.text !== 'Checks done · you can confirm'),
      bottomOn: Boolean(bottom), bottomText: bottom ? bottom[0] : '', bottomStyle: 'margin: 0; padding-top: 4px; text-align: center; font-size: 12px; color: ' + (bottom ? bottom[1] : '#737373'),
    });
  }
  if (unsuccessful && hg) {
    const failed = br.failedOn || br.date;
    const seen = br.lostReason === 'returned-to-heat';
    const phase = seen ? (S.today <= failed ? 'window' : 'before') : hg.phase;
    const toGo = diffDays(S.today, hg.from);
    const T = {
      window: ['#A7F3D0', '#ECFDF5', '#065F46', '#059669', '0 0 0 4px #D1FAE5'],
      before: ['#BFDBFE', '#EFF6FF', '#1E40AF', '#1D4ED8', 'none'],
      beyond: ['#FDE68A', '#FFFBEB', '#92400E', '#B45309', 'none'],
    }[phase];
    const title = seen ? (S.today <= failed ? 'In heat now (seen ' + short(failed) + ')' : 'Seen in heat ' + short(failed))
      : phase === 'window' ? 'In her heat days now' : phase === 'before' ? 'Heat expected ' + short(hg.from) + ' – ' + short(hg.to) : 'Heat days passed';
    const body = seen ? (S.today <= failed ? 'Breed her while she shows heat signs.' : 'If she wasn’t bred, her next heat is about 3 weeks later (around ' + short(addDays(failed, 21)) + ').')
      : phase === 'window' ? short(hg.from) + ' – ' + short(hg.to) + '. Watch her and breed her when you see heat.'
      : phase === 'before' ? 'Too early to breed her yet — ' + (toGo === 1 ? '1 day' : toGo + ' days') + ' to go.'
      : 'They were ' + short(hg.from) + ' – ' + short(hg.to) + '. Breed her when you see heat.';
    Object.assign(x, {
      statusLine: br.reason === 'lost' ? 'Pregnancy lost ' + short(failed) + ' · ' + (LOST_LABEL[br.lostReason] || 'Other') : 'Not pregnant',
      bredDate: fmt(br.date), boarTag: S.boar ? S.boar.id : '',
      heatBox: 'margin-top: 12px; padding: 10px 12px; border-radius: 12px; border: 1px solid ' + T[0] + '; background: ' + T[1] + '; color: ' + T[2],
      heatDot: 'flex-shrink: 0; width: 8px; height: 8px; border-radius: 999px; background: ' + T[3] + '; box-shadow: ' + T[4],
      heatTitle: title, heatBody: body, rebreedLabel: 'Rebreed ' + S.sow.id,
    });
  }
  return x;
}

// "What happened to all her piglets?" (LitterEndWindow): Weaned (from 3 weeks
// old) · All died · Gone early, each with its own fields, then Save.
const LITTER_CHOICES = [['weaned', 'Weaned'], ['died', 'All died'], ['gone', 'Gone early']];
const DIED_WHY = [['crushed', 'Crushed'], ['diarrhea', 'Diarrhea'], ['sick', 'Sick'], ['weak', 'Weak'], ['cold', 'Cold'], ['other', 'Other']];
const GONE_WHY = [['sold', 'Sold'], ['to-sow', 'Given to another sow'], ['bottle', 'Fed by bottle'], ['other', 'Other']];
const WEAN_MIN = 21;
// Her heat after her piglets are done: nursed 21+ days → 4–7 days after; less → 25–28.
function heatAfter(end, nursed) {
  const soon = nursed >= 21;
  const from = addDays(end, soon ? 4 : 25), to = addDays(end, soon ? 7 : 28);
  return { soon, date: from.slice(0, 7) === to.slice(0, 7) ? short(from) + '–' + Number(to.slice(8)) : short(from) + '–' + short(to) };
}
function litterVM(S, F, act, lit, GLOW, put) {
  const far = S.fw.farrowed;
  const r = S.weanReason || null;
  const day = Math.max(0, diffDays(far.date, S.today));
  const wean = addDays(far.date, WEAN_DAYS);
  const canWean = addDays(far.date, WEAN_MIN) <= S.today;
  const count = S.weanCount || '';
  const blocked = !r || (r === 'weaned' && !count);
  const heat = heatAfter(S.today, day);
  const fx = {
    weanTitle: S.sow.id + '’s piglets',
    weanSub: 'Born ' + short(far.date) + ' · ' + far.alive + ' alive · Day ' + day + ' of ' + WEAN_DAYS + ' · wean on ' + short(wean),
    weanChoices: LITTER_CHOICES.map(([v, label]) => {
      const on = r === v, off = v === 'weaned' && !canWean;
      const sub = off ? 'From ' + short(addDays(far.date, WEAN_MIN)) : v === 'gone' ? 'sold or moved' : '';
      return {
        label, sub, hasSub: Boolean(sub), onClick: act('weanReason', v), i1: v === 'weaned', i2: v === 'died', i3: v === 'gone',
        style: 'display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 6px 10px; border-radius: 12px; text-align: center; font: ' + (on ? 600 : 400) + ' 13px/1.25 ' + F + '; cursor: ' + (off ? 'not-allowed' : 'pointer') + '; '
          + (off ? 'border: 1px solid #E5E5E5; background: #FAFAFA; color: #A3A3A3' : on ? (v === 'died' ? 'border: 1px solid #FECACA; background: #FEF2F2; color: #B91C1C; box-shadow: inset 0 0 0 1px #FECACA' : 'border: 1px solid #059669; background: #ECFDF5; color: #064E3B; box-shadow: inset 0 0 0 1px #059669') : 'border: 1px solid #E5E5E5; background: #FFFFFF; color: #404040')
          + (lit('weanOpt:' + v) ? '; ' + GLOW : ''),
        icon: 'display: flex; color: ' + (off ? '#D4D4D4' : on ? (v === 'died' ? '#B91C1C' : '#047857') : '#737373'),
      };
    }),
    weanIsW: r === 'weaned', weanIsEnd: r === 'died' || r === 'gone', weanAny: Boolean(r),
    weanDate: fmt(S.today), weanEarly: r === 'weaned' && S.today < wean, weanEarlyText: 'Early. Her wean day is ' + short(wean) + '. You can still save.',
    weanCountVal: count || String(far.alive), weanCountStyle: 'width: 96px; box-sizing: border-box; padding: 9px 12px; border-radius: 12px; border: 1px solid #D4D4D4; background: #FFFFFF; font: 400 14px ' + F + '; text-align: left; cursor: pointer; color: ' + (count ? '#171717' : '#A3A3A3') + (lit('weanCount') ? '; ' + GLOW : ''),
    weanOutOf: 'out of ' + far.alive, weanLostOn: Boolean(count) && far.alive - Number(count) > 0,
    weanLost: (far.alive - Number(count || 0)) === 1 ? '1 died, was sold, or was moved before weaning.' : (far.alive - Number(count || 0)) + ' died, were sold, or were moved before weaning.',
    weanWhyLabel: r === 'gone' ? 'What happened?' : 'Why?', weanWhyCols: 'display: grid; gap: 6px; grid-template-columns: repeat(' + (r === 'gone' ? 2 : 3) + ', minmax(0, 1fr))',
    weanWhys: (r === 'gone' ? GONE_WHY : DIED_WHY).map(([v, label]) => ({
      label, onClick: act('weanWhy', v),
      style: 'overflow: hidden; white-space: nowrap; text-overflow: ellipsis; padding: 8px 6px; border-radius: 8px; font: ' + (S.weanWhy === v ? 600 : 400) + ' 12px ' + F + '; cursor: pointer; ' + (S.weanWhy === v ? 'border: 1px solid #059669; background: #ECFDF5; color: #065F46' : 'border: 1px solid #E5E5E5; background: #FFFFFF; color: #404040') + (lit('weanWhy:' + v) ? '; ' + GLOW : ''),
    })),
    weanSum: (r === 'weaned' ? 'Her piglets are done. Weaning is marked done.' : 'Her piglets are done. Weaning is no longer needed.') + ' She can be bred again. Watch for her heat signs: she stands still when you press her back or when a boar is brought to her.' + (heat.soon ? '' : ' If you skip her first heat, her next one comes about 3 weeks later.'),
    weanBtnLabel: r ? 'Save' : 'Pick what happened',
  };
  LITTER_CHOICES.forEach(([v]) => { A_put(put, 'weanOpt:' + v, act('weanReason', v)); });
  (r === 'gone' ? GONE_WHY : DIED_WHY).forEach(([v]) => { A_put(put, 'weanWhy:' + v, act('weanWhy', v)); });
  A_put(put, 'weanCount', act('weanCount'));
  put('weanYes', 'width: 100%; padding: 13px 0; border: none; border-radius: 12px; font: 600 14px ' + F + '; ' + (blocked ? 'background: #6EE7B7; color: #FFFFFF; cursor: not-allowed; ' : 'background: #059669; color: #FFFFFF; cursor: pointer; '), act('weanYes'));
  return fx;
}
const A_put = (put, k, onClick) => put(k, '', onClick);

// Sidebar: which page each row opens (the rest say they're outside the practice).
const NAV_PAGES = ['dash', 'breed', 'sows', null, null, 'health', 'care', 'team', null, null];
const NAV_NAMES = ['Dashboard', 'Breeding & Farrowing', 'Sows & Boars', 'Calendar', 'Tasks', 'Health Assessment', 'Vaccination & Care', 'Caretaker', 'Sow Analytics', 'Settings'];
const PAGE_ROW = { dash: 0, breed: 1, sows: 2, health: 5, care: 6, team: 7 };
const F = 'Inter, system-ui, sans-serif';
const COACH_BTN = 'padding: 8px 16px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px Inter, system-ui, sans-serif; white-space: nowrap; cursor: pointer; ';
const GLOW = 'box-shadow: 0 0 0 3px #FFFFFF, 0 0 0 6px #10B981; animation: glow 1.3s ease-in-out infinite; position: relative; z-index: 2; ';
const BTN_SM = 'display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 8px 16px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ';
const BTN_LG = 'width: 100%; display: flex; align-items: center; justify-content: center; padding: 16px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ';
const radio = (on, tone) => ({
  style: 'display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-radius: 12px; font: 500 14px ' + F + '; cursor: pointer; ' + (on ? (tone === 'red' ? 'border: 1px solid #FCA5A5; background: #FEF2F2; color: #991B1B; ' : 'border: 2px solid #059669; background: #ECFDF5; color: #065F46; ') : 'border: ' + (tone === 'red' ? '1px' : '2px') + ' solid #E5E5E5; background: #FFFFFF; color: #404040; '),
  radio: 'display: flex; align-items: center; justify-content: center; width: 16px; height: 16px; box-sizing: border-box; border-radius: 999px; flex-shrink: 0; border: 2px solid ' + (on ? (tone === 'red' ? '#DC2626; background: #DC2626' : '#059669; background: #059669') : '#D4D4D4'),
  dot: on ? 'width: 6px; height: 6px; border-radius: 999px; background: #FFFFFF' : 'display: none',
});
const card = (ring) => 'position: relative; display: flex; flex-direction: column; background: #FFFFFF; border-radius: 16px; border: 1px solid #F5F5F5; box-shadow: 0 1px 2px rgba(0,0,0,0.05)' + (ring ? ', 0 0 0 2px #FFFFFF, 0 0 0 4px #10B981' : '');

class Component extends DCLogic {
  constructor(props) { super(props); this.state = { step: 0, mode: (props && props.startMode) || 'login', sim: null }; }
  nextStep() {
    const v = this.renderVals();
    const sim = this.state.sim;
    const k = v.coach && v.coach.lits ? v.coach.lits[0] : null;
    if (!k || !sim) return;
    const get = (p) => p.split('.').reduce((o, x) => (o == null ? undefined : o[x]), v);
    const press = (f) => { if (typeof f === 'function') f(); };
    const QS = ['appetite', 'activity', 'movement', 'body', 'signs', 'preg', 'behavior'];
    if (k.startsWith('nav:')) return press(get('navClick' + { dash: 0, breed: 1, sows: 2, health: 5, care: 6, team: 7 }[k.slice(4)]));
    if (k.startsWith('row')) return press(get('dr' + k.slice(3) + '.onClick'));
    if (k === 'idType') return press(v.h.idTag);
    if (k === 'bfOption') return press(sim.bf && sim.bf.open === 'sow' ? v.A.bfOptSow : v.A.bfOptBoar);
    if (k === 'heatResult') return press(v.hm.results[0].onClick);
    if (k === 'heatOpt:heat') return press(v.hm.results[1].onClick);
    if (k === 'heatMethod') return press(v.hm.methods[0].onClick);
    if (k === 'heatMethod:scan') return press(v.hm.methods[2].onClick);
    if (k === 'heatOpt:no-heat') return press(v.hm.results[0].onClick);
    if (k.startsWith('penBack:')) return press(v.fx.pbOpts[0].onClick);
    if (k === 'penBackYes' || k === 'soldYes' || k === 'soldCount') return press(v.A[k]);
    if (k.startsWith('view:')) { const t = v.viewTabs.find((x) => x.key === k.slice(5)); return press(t && t.onClick); }
    if (k === 'npYes' || k === 'confirmYes' || k === 'applyYes') return press(v.dg.onYes);
    if (k.startsWith('opt:')) { const [, key, val] = k.split(':'); const q = v.as.qs[QS.indexOf(key)]; const i = key === 'signs' || key === 'preg' ? 0 : key === 'body' ? 1 : { normal: 0, reduced: 1, none: 2 }[val]; return press(q && q.opts[i] && q.opts[i].onClick); }
    if (k.startsWith('optq:')) { const key = k.slice(5); const q = v.as.qs[QS.indexOf(key)]; return press(q && q.opts[key === 'body' ? 1 : 0].onClick); }
    if (k.startsWith('fu:')) { const p = v.as.fuPicks.find((x) => x.label === k.slice(3)); return press(p && p.onClick); }
    if (k.startsWith('careTab:')) { const t = v.cr.tabs[['before', 'after', 'piglets'].indexOf(k.slice(8))]; return press(t && t.onClick); }
    return press(v.A[k]);
  }
  renderVals() {
    const { step, mode } = this.state;
    const sim = this.state.sim;
    const tourOn = mode === 'tour';
    const s = tourOn ? STEPS[step] : {};
    const set = (patch) => { this.setState(patch); scrollToLit(); };
    const act = (type, arg) => () => {
      const prev = this.state.sim;
      const keep = type !== 'info' && type !== 'toastClose' && type !== 'partsMenu' && !prev.modal;
      const hist0 = this.state.hist || [];
      const last = hist0[hist0.length - 1];
      const same = last && JSON.stringify({ ...last, toast: null, flash: null }) === JSON.stringify({ ...prev, toast: null, flash: null });
      this.setState({ sim: simAct(prev, type, arg), hist: keep && !same ? [...hist0, prev].slice(-60) : hist0 });
      scrollToLit();
    };
    const back = () => {
      const key = (x) => JSON.stringify({ ...x, toast: null, flash: null, modal: null });
      const hist = [...(this.state.hist || [])];
      // Skip saved states that look the same as now (e.g. a window opened and closed).
      while (hist.length && key(hist[hist.length - 1]) === key(this.state.sim)) hist.pop();
      if (!hist.length) return;
      const to = hist.pop();
      this.setState({ sim: { ...to, toast: null, flash: null, modal: null, parts: { ...(to.parts || {}), ...(this.state.sim.parts || {}) } }, hist });
      scrollToLit();
    };
    const practice = mode === 'sim';
    const real = mode === 'real';
    const inApp = practice || real;
    const page = inApp ? sim.page : 'dash';
    const guide = practice && !sim.receipt ? simGuide(sim, false) : null;
    const lits = guide ? guide.lits : [];
    const lit = (k) => lits.includes(k);

    // ---- Sidebar ----
    const vals = {};
    const activeNav = inApp ? PAGE_ROW[page] : 0;
    for (let i = 0; i < 10; i++) {
      const tourLit = tourOn && s.nav === i;
      const navLit = lit('nav:' + NAV_PAGES[i]);
      const active = i === activeNav;
      vals['nav' + i] = ROW + (tourLit
        ? 'z-index: 20; background: #FFFFFF; color: #047857; box-shadow: 0 0 0 3px #10B981, 0 0 0 9999px rgba(0,0,0,0.5)'
        : navLit ? GLOW + 'background: #FFFFFF; color: #047857'
        : active ? 'background: #ECFDF5; color: #047857' : 'background: transparent; color: #525252');
      vals['navClick' + i] = practice ? (NAV_PAGES[i] ? act('nav', NAV_PAGES[i]) : act('info', NAV_NAMES[i] + ' isn’t part of this practice. You can open it in the app.')) : undefined;
      vals['ic' + i] = tourLit || navLit || active ? '#059669' : '#A3A3A3';
      vals['sub' + i] = 'display: block; margin-top: 2px; font-size: 11px; font-weight: 400; color: ' + (tourLit || navLit || active ? 'rgba(4,120,87,0.75)' : '#737373');
      vals['dot' + i] = active && !tourLit ? 'position: absolute; right: 6px; top: 50%; margin-top: -3px; width: 6px; height: 6px; border-radius: 999px; background: #10B981' : 'display: none';
    }
    const top = s.nav === undefined ? 0 : Math.min(rowTop(s.nav) - 10, 800 - 340);
    const tour = {
      ...vals,
      centered: tourOn && Boolean(s.center),
      spotlit: tourOn && !s.center && s.nav !== undefined,
      isWelcome: Boolean(s.center && !s.done),
      isDone: Boolean(s.done),
      center: this.props.guest === false && step === 0
        ? { title: 'Welcome to the Sow2Track tour!', body: 'This is Dela Cruz Piggery, a practice farm. This short tour shows you where things are. Nothing you do here is saved.' }
        : { title: s.title || '', body: s.body || '' },
      card: { title: s.title || '', body: s.body || '', chips: s.chips || [], hasChips: Boolean(s.chips && s.chips.length), hasLine: Boolean(s.line), lineLabel: s.lineLabel || '', line: s.line || '', note: s.note || '' },
      stepNo: String(step),
      nextLabel: step === STEPS.length - 2 ? 'Finish' : 'Next',
      popClass: step % 2 ? 'pop-a' : 'pop-b',
      cardStyle: 'position: absolute; left: 258px; top: ' + top + 'px; width: 400px; box-sizing: border-box; z-index: 30; background: #FFFFFF; border-radius: 16px; padding: 18px 20px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25);',
      dots: STEPS.slice(1, -1).map((_, i) => ({ style: 'height: 7px; border-radius: 999px; transition: width .3s; width: ' + (i + 1 === step ? '18px' : '7px') + '; background: ' + (i + 1 === step ? '#059669' : '#D4D4D4') })),
      next: () => set({ step: Math.min(step + 1, STEPS.length - 1) }),
      back: () => set(step <= 1 ? { step: 0, mode: 'tour' } : { step: step - 1 }),
      // Your farm is ready: Continue starts the tour, Skip goes to its last card.
      readyOn: mode === 'ready', readyContinue: () => set({ mode: 'tour', step: 1 }), readySkip: () => set({ mode: 'tour', step: STEPS.length - 1 }),
      finish: () => set({ step: STEPS.length - 1 }),
      restart: () => set({ step: 0, mode: 'tour', sim: null }),
      loginOn: mode === 'login', tryDemo: () => set({ mode: 'tour', step: 0, sim: null, hist: [] }),
      exitDemo: () => (this.props.onExit ? this.props.onExit() : set({ mode: 'login', step: 0, sim: null, hist: [] })),
      createAcct: () => (this.props.onCreate ? this.props.onCreate() : set({ mode: 'login', step: 0, sim: null, hist: [] })),
      guest: this.props.guest !== false, owner: this.props.guest === false,
      lbl: this.props.guest === false
        ? { chip: 'Practice farm · nothing is saved', exit: 'Exit tour', endTag: 'Practice', endLine: 'Nothing was saved', endMain: 'Go to my Dashboard', endOther: 'Back to Settings' }
        : { chip: 'Demo farm · nothing is saved', exit: 'Exit demo', endTag: 'Demo', endLine: 'Nothing was saved · ready for your own farm?', endMain: 'Create my farm', endOther: 'Back to sign in' },
      lookAround: () => set({ mode: 'home', sim: null }),
      startPractice: () => set({ mode: 'sim', sim: simStart('dash'), hist: [] }),
      dateLabel: inApp ? longDate(sim.today) : 'Monday, November 30, 2026',
      pDash: !inApp || page === 'dash',
    };
    if (!inApp) return withDefaults({ ...tour, ...EMPTY });

    // ---- The practice ----
    const S = sim;
    const br = S.br;
    const c = br && (br.status === 'pending' || br.status === 'unsuccessful') ? checkStatus(br, S.today) : null;
    const day = br ? diffDays(br.date, S.today) : 0;
    const stage = !br ? 'open' : br.status === 'gestation' ? 'gest' : br.status === 'pending' ? 'await' : br.status === 'farrowed' ? 'lact' : 'open';
    const idText = (o, kind) => (o ? ID_TEXT[o.idType].short + ' · Pen ' + o.pen : '');
    // Buttons that glow when the helper card points at them.
    const BASE = {
      regSow: BTN_SM, regBoar: BTN_SM, recBreed: BTN_SM, submitReg: BTN_LG, submitBreed: BTN_LG,
      sowsTabSows: 'padding: 10px 24px; border: none; border-bottom: 2px solid ' + (S.sowsTab === 'sows' ? '#059669; color: #047857' : 'transparent; color: #737373') + '; background: transparent; font: 500 14px ' + F + '; cursor: pointer; ',
      boarsTab: 'padding: 10px 24px; border: none; border-bottom: 2px solid ' + (S.sowsTab === 'boars' ? '#059669; color: #047857' : 'transparent; color: #737373') + '; background: transparent; font: 500 14px ' + F + '; cursor: pointer; ',
      saveHeat: 'flex: 1; padding: 10px 16px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ',
      rebreedYes: 'flex: 1; padding: 12px 0; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 500 14px ' + F + '; cursor: pointer; ',
recView: 'display: flex; align-items: center; gap: 4px; padding: 6px 12px; border-radius: 8px; border: 1px solid #A7F3D0; background: #FFFFFF; color: #047857; font: 600 12px ' + F + '; cursor: pointer; ',
      applyAll: 'padding: 6px 12px; border: none; border-radius: 8px; background: #059669; color: #FFFFFF; font: 600 12px ' + F + '; cursor: pointer; ',
      planCheck: 'flex-shrink: 0; display: flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 8px; font: 600 12px ' + F + '; cursor: pointer; ' + (S.healthPlanned ? 'border: 1px solid #D4D4D4; background: #FFFFFF; color: #404040; ' : 'border: 1.5px solid #059669; background: #FFFFFF; color: #047857; '),
      startAssess: 'flex: 1; height: 40px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ',
      rebreed: 'flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 0; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 500 14px ' + F + '; cursor: pointer; ',
    };
    const ACTIONS = {
      regSow: act('openReg', 'sow'), regBoar: act('openReg', 'boar'), recBreed: act('openBreed'),
      submitReg: real ? act('info', 'In the app, this saves your real sow.') : act('submitReg'), submitBreed: act('submitBreed'),
      sowsTabSows: act('sowsTab', 'sows'), boarsTab: act('sowsTab', 'boars'),
      saveHeat: act('saveHeat'), rebreedYes: act('rebreedYes'), applyAll: act('applyAll'), recView: act('recOpen'),
      planCheck: act('health', 'plan'), startAssess: act('openAssess'), rebreed: act('openRebreed'),
    };
    // Record heat check / Confirm Pregnant / Not pregnant: the app's own rules.
    if (c) {
      const can = !c.block;
      BASE.heat = 'width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 8px 0; border-radius: 12px; background: #FFFFFF; font: 500 14px ' + F + '; ' + (can ? 'border: 1px solid #A7F3D0; color: #047857; cursor: pointer; ' : 'border: 1px solid #E5E5E5; color: #A3A3A3; cursor: not-allowed; ');
      ACTIONS.heat = can ? act('openHeat') : undefined;
      const tooEarly = day < 18;
      const cb = 'flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 0; border-radius: 12px; font: 500 14px ' + F + '; ';
      BASE.confirm = cb + (c.suggestion !== 'confirm'
        ? (true ? 'border: 2px solid #A7F3D0; background: #FFFFFF; color: #6EE7B7; cursor: not-allowed; ' : 'border: 2px solid #059669; background: #FFFFFF; color: #047857; cursor: pointer; ')
        : 'border: none; background: #059669; color: #FFFFFF; cursor: pointer; box-shadow: 0 0 0 1px #FFFFFF, 0 0 0 3px #6EE7B7; ');
      ACTIONS.confirm = tooEarly || c.phase !== 'no-return' ? undefined : act('openConfirm');
      const npOff = tooEarly && !c.heatSeen;
      BASE.notPregnant = cb + (c.suggestion === 'unsuccessful' ? 'border: 1px solid #DC2626; background: #DC2626; color: #FFFFFF; cursor: pointer; ' : 'border: 1px solid #FECACA; background: #FEF2F2; color: #B91C1C; ' + (npOff ? 'opacity: 0.6; cursor: not-allowed; ' : 'cursor: pointer; '));
      ACTIONS.notPregnant = npOff ? undefined : act('openNotPreg');
    }
    const L = {};
    const A = {};
    // The glow keeps a button where it is (the phone's round button stays at the bottom).
    const glowFor = (base) => (base.includes('position: absolute') ? GLOW.replace('position: relative; z-index: 2; ', '') : GLOW);
    Object.keys(BASE).forEach((k) => { L[k] = BASE[k] + (lit(k) ? glowFor(BASE[k]) : ''); A[k] = ACTIONS[k]; });
    L.viewGlow = '';
    const info = (t) => act('info', t);
    const later = 'This works in the app. In this practice, follow the glowing button.';
    const h = {
      next: () => this.nextStep(),
      search: info('Search works in the app. In this practice, there is one sow and one boar.'),
      regSow: act('openReg', 'sow'), close: act('close'), multiple: info('Register Multiple saves several at once. This practice adds one.'),
      idTag: act('idType', 'ear_tag'), idNotch: act('idType', 'ear_notch'), idName: act('idType', 'name'),
      edit: info(later), del: info(later), delCheck: info(later), pick: info('In this practice, there is one sow.'),
      notYet: info('Not yet — this opens near her farrowing date.'), farrowed: info('Farrowed comes later, on her due date. The practice stops at In Gestation.'),
      lost: info('Use this only if she loses the pregnancy. Not needed in this practice.'),
      view: act('viewAssess'), give: info('In the app, this gives her heat check to a caretaker. It goes to their phone.'),
      careGest: act('set', { careGroup: 'gest' }), careOpen: act('set', { careGroup: 'open' }),
      careLater: info('After-farrowing and piglet care get their dates when she farrows.'), recView: act('recOpen'),
      careCard: info('In the app, a card opens its actions: Mark Done (on its day), Give to caretaker, Edit and Delete.'), careAdd: info('+ Add plans another vaccine, medicine or practice for this timing.'),
      careGiven: info('Record care given is for care that isn’t on the schedule, like medicine for a sick sow.'),
      photo: info('In the app, you can add up to 5 photos.'), history: info('History lists all her health checks. This practice has one.'),
      statGest: act('view', 'gestation'), statAfter: act('view', 'after'),
      undo: act('undo'), toastClose: act('toastClose'),
      stop: act('skipAll'),
      goCare: act('side', 'care'), goHealth: act('side', 'health'), goTeam: act('team'), goFarrow: act('farrow'), back, rbOpen: act('rbOpen'),
      goReal: () => set({ mode: 'real', sim: { ...simStart('sows'), modal: 'sow' } }),
      goHome: () => set({ mode: 'home', sim: null }),
    };

    // Sows & Boars
    const sowTabsDef = [['gest', 'In Gestation', '#059669'], ['await', 'Awaiting Check', '#F59E0B'], ['lact', 'After Farrowing', '#EC4899'], ['open', 'Open', '#2563EB']];
    const sowTab = S.sowStatus || stage;
    const sowTabs = sowTabsDef.map(([key, label, dot]) => ({
      label, n: String(S.sow && stage === key ? 1 : 0), onClick: act('set', { sowStatus: key }),
      style: 'display: flex; align-items: center; gap: 8px; padding: 6px 16px; border: none; border-radius: 8px; font: 600 14px ' + F + '; cursor: pointer; ' + (sowTab === key ? 'background: #FFFFFF; color: #171717; box-shadow: 0 1px 2px rgba(0,0,0,0.06)' : 'background: transparent; color: #737373'),
      dot: 'width: 8px; height: 8px; border-radius: 999px; background: ' + dot,
    }));
    const tone = { open: ['#3B82F6', '#DBEAFE', '#1D4ED8', '#EFF6FF', '#DBEAFE', 'Open'], await: ['#FBBF24', '#FEF3C7', '#B45309', '#FFFBEB', '#FEF3C7', 'Awaiting Check'], gest: ['#10B981', '#D1FAE5', '#047857', '#ECFDF5', '#D1FAE5', 'In Gestation'], lact: ['#EC4899', '#FCE7F3', '#BE185D', '#FDF2F8', '#FCE7F3', 'After Farrowing'] }[stage];
    const sc = S.sow ? {
      id: S.sow.id, just: S.flash === 'sow', cardStyle: card(S.flash === 'sow') + '; padding: 20px 16px 16px; height: 100%; box-sizing: border-box',
      strip: 'position: absolute; left: 0; right: 0; top: 0; height: 4px; border-radius: 16px 16px 0 0; background: ' + tone[0],
      badge: 'display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 40px; height: 40px; border-radius: 999px; background: ' + tone[1] + '; color: ' + tone[2],
      chip: 'display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; padding: 4px 12px; border-radius: 999px; background: ' + tone[3] + '; color: ' + tone[2] + '; font-size: 12px; font-weight: 500',
      chipDot: 'width: 6px; height: 6px; border-radius: 999px; background: ' + tone[0], chipText: tone[5],
      panel: 'margin-top: 16px; border-radius: 12px; border: 1px solid ' + tone[4] + '; background: ' + tone[3] + '; padding: 12px',
      isTag: S.sow.idType === 'ear_tag', isNotch: S.sow.idType === 'ear_notch', isName: S.sow.idType === 'name', idLine: idText(S.sow),
      open: stage === 'open', waiting: stage === 'await', gest: stage === 'gest',
      bredShort: br ? short(br.date) : '',
      next: c ? (day < 18 ? 'Check her for heat from ' + short(c.windows.first.from) + ' (Day 18)' : day <= 24 ? 'Check her for heat now — until ' + short(c.windows.first.to) : day < 38 ? '2nd heat check from ' + short(c.windows.second.from) + ' (Day 38)' : day <= 45 ? '2nd heat check now — until ' + short(c.windows.second.to) : 'Both heat checks are past — decide her pregnancy') : '',
      win1: c ? '1st: ' + short(c.windows.first.from) + ' – ' + short(c.windows.first.to) : '', win2: c ? '2nd: ' + short(c.windows.second.from) + ' – ' + short(c.windows.second.to) : '',
      registered: fmt(S.sow.registered),
    } : { id: '' };
    const bc = S.boar ? {
      id: S.boar.id, just: S.flash === 'boar', cardStyle: card(S.flash === 'boar') + '; padding: 20px 16px 16px',
      isTag: S.boar.idType === 'ear_tag', isNotch: S.boar.idType === 'ear_notch', isName: S.boar.idType === 'name', idLine: idText(S.boar),
      work: br ? '1 sow bred' : 'Not used for breeding yet', registered: fmt(S.boar.registered),
    } : { id: '' };

    // The breeding card (Awaiting Check / Needs Rebreeding)
    const fill = (r) => {
      const bg = r.kind === 'done' ? 'background: #10B981' : r.kind === 'bad' ? 'background: #EF4444' : r.kind === 'due' ? 'background: #F59E0B' : r.kind === 'missed' ? 'background: #FFFFFF; border: 1px solid #FCA5A5' : 'background: #FFFFFF; border: 1px solid #FCD34D';
      return { style: 'position: absolute; top: 2px; height: 12px; box-sizing: border-box; border-radius: 999px; ' + bg + '; left: ' + (r.from / 46) * 100 + '%; width: ' + ((r.to - r.from + 1) / 46) * 100 + '%' };
    };
    const rowStyle = (k) => 'white-space: nowrap; text-align: right; font-weight: 500; ' + (k === 'done' ? 'color: #047857' : k === 'bad' ? 'color: #B91C1C' : k === 'due' ? 'padding: 2px 8px; border-radius: 999px; background: #EFF6FF; color: #1D4ED8' : k === 'missed' ? 'color: #B45309' : 'color: #A3A3A3');
    const mBox = (m) => !m ? {} : {
      box: 'margin-top: 8px; border-radius: 12px; padding: 10px 12px; font-size: 14px; border: 1px solid ' + (m.tone === 'bad' ? '#FECACA; background: #FEF2F2; color: #991B1B' : '#A7F3D0; background: #ECFDF5; color: #065F46'),
      title: 'margin: 0 0 2px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.4px; color: ' + (m.tone === 'bad' ? '#B91C1C' : '#047857'),
    };
    const unsuccessful = Boolean(br && br.status === 'unsuccessful');
    const hg = unsuccessful || S.modal === 'rebreed' ? heatGuide(br.failedOn || br.date, S.today) : null;
    const pm = c ? mBox(c.meaning) : {};
    const pc = c ? {
      sow: S.sow.id, sub: 'Landrace' + (br.attempt > 1 ? ' · Attempt ' + br.attempt : ''),
      cardStyle: card(Boolean(S.flash)), strip: 'position: absolute; left: 0; right: 0; top: 0; height: 4px; border-radius: 16px 16px 0 0; background: ' + (unsuccessful ? '#EF4444' : '#FBBF24'),
      flashOn: Boolean(S.flash) && S.flash !== 'sow' && S.flash !== 'boar', flash: S.flash === 'card' ? '✓ Just added' : S.flash === 'saved' ? '✓ Saved' : '✓ Moved here',
      unsuccessful, pending: !unsuccessful, bredOn: fmt(br.date), bredShort: short(br.date), boar: S.boar.id, day: String(day),
      status: c.status, statusStyle: 'margin: 2px 0 0; font-size: 14px; font-weight: 500; color: ' + (c.tone === 'good' ? '#047857' : c.tone === 'bad' ? '#B91C1C' : '#92400E'),
      fills: c.rows.map(fill), marker: 'position: absolute; top: 1px; width: 14px; height: 14px; margin-left: -7px; border-radius: 999px; border: 2px solid #FFFFFF; box-sizing: border-box; background: #B45309; box-shadow: 0 1px 2px rgba(0,0,0,0.2); left: ' + (Math.min(day, 46) / 46) * 100 + '%',
      rows: c.rows.map((r) => ({ label: r.label, range: r.range, text: r.text, style: rowStyle(r.kind) })),
      hasMeaning: Boolean(c.meaning), meaningText: c.meaning ? c.meaning.text : '', meaningBox: pm.box || '', meaningTitle: pm.title || '',
      mUp: Boolean(c.meaning && c.meaning.icon === 'up'), mCheck: Boolean(c.meaning && c.meaning.icon === 'check'), mBad: Boolean(c.meaning && c.meaning.tone === 'bad'),
      list: c.checks.map((k) => ({ day: String(k.day), result: k.result === 'heat' ? 'Heat seen' : 'No heat', method: k.method === 'boar' ? 'Boar near her' : 'Pressed on her back', dot: 'flex-shrink: 0; width: 6px; height: 6px; border-radius: 999px; background: ' + (k.result === 'heat' ? '#EF4444' : '#10B981') })),
      decided: c.decided, showWho: !c.decided,
      blockOn: Boolean(c.block && c.block.text), block: c.block && c.block.text ? c.block.text : '',
      reminderOn: Boolean(c.reminder), reminder: c.reminder || '',
      // The practice keeps Confirm locked until both checks — no "you can still confirm".
      noCheckNote: false, tooEarly: !unsuccessful && day < 18, decideFrom: fmt(addDays(br.date, 18)),
    } : { sow: S.sow ? S.sow.id : '', fills: [], rows: [], list: [] };
    if (S.sow && stage === 'await' && c) { sc.fills = pc.fills; }
    // In Gestation
    const due = br ? addDays(br.date, GESTATION) : null;
    const gday = Math.min(day, GESTATION);
    const pct = Math.round((gday / GESTATION) * 100);
    const gc = br ? {
      sub: 'Landrace · Boar ' + (S.boar ? S.boar.id : ''), cardStyle: card(S.flash === 'moved' && br.status === 'gestation'), flashOn: S.flash === 'moved' && br.status === 'gestation',
      left: String(GESTATION - day), due: fmt(due), dueShort: short(due), bred: fmt(br.date), day: String(gday), week: String(Math.max(1, Math.ceil(gday / 7))), pct: String(pct),
      bar: 'height: 100%; background: #059669; width: ' + pct + '%',
      cleanShort: short(addDays(due, -10)), cleanIn: String(GESTATION - 10 - day), moveShort: short(addDays(due, -7)), moveIn: String(GESTATION - 7 - day),
    } : {};
    // Tabs on Breeding & Farrowing
    const views = [['gestation', 'In Gestation', '#059669', stage === 'gest'], ['awaiting', 'Awaiting Check', '#F59E0B', Boolean(br && br.status === 'pending')], ['rebreed', 'Needs Rebreeding', '#EF4444', unsuccessful], ['after', 'After Farrowing', '#EC4899', Boolean(br && br.status === 'farrowed')]];
    const viewTabs = views.map(([key, label, dot, has]) => ({
      key,
      label, n: has ? '1' : '0', onClick: act('view', key),
      style: 'display: flex; align-items: center; gap: 8px; padding: 6px 16px; border: none; border-radius: 8px; font: 600 14px ' + F + '; cursor: pointer; ' + (S.view === key ? 'background: #FFFFFF; color: #171717; box-shadow: 0 1px 2px rgba(0,0,0,0.06); ' : 'background: transparent; color: #737373; ') + (lit('view:' + key) ? GLOW : ''),
      dot: 'width: 8px; height: 8px; border-radius: 999px; background: ' + dot,
    }));
    const showPending = (S.view === 'awaiting' && br && br.status === 'pending') || (S.view === 'rebreed' && unsuccessful);
    const showGest = S.view === 'gestation' && stage === 'gest';
    // Care
    const careDates = due ? [addDays(due, -28), addDays(due, -21), addDays(due, -14), addDays(due, -10), null] : [];
    const careRows = [['4 weeks before', 'E. coli Vaccine'], ['3 weeks before', 'Mycoplasma Vaccine'], ['2 weeks before', 'Mycoplasma E. coli Vaccine'], ['10 days before', 'Deworming'], ['Farrowing day', 'Antibiotic Injection']].map(([when, name], i) => ({
      when, name, status: S.careApplied ? 'Planned · ' + (careDates[i] ? fmt(careDates[i]) : 'on farrowing day') : '+ Add',
      right: S.careApplied ? 'flex-shrink: 0; padding: 4px 10px; border-radius: 999px; background: #EFF6FF; color: #1D4ED8; font-size: 12px; font-weight: 600' : 'flex-shrink: 0; display: flex; align-items: center; gap: 4px; padding: 6px 12px; border-radius: 8px; border: 1px solid #E5E5E5; color: #525252; font-size: 12px; font-weight: 600',
    }));
    // Health
    const hsStage = stage === 'gest' ? 'Gestation Day ' + gday : stage === 'await' ? 'Bred · Day ' + day : unsuccessful ? 'Needs rebreeding' : 'Open';
    const assessed = S.healthPlanned && S.healthAssessed;
    const hs = {
      all: S.sow ? '1' : '0', gest: stage === 'gest' ? '1' : '0', other: S.sow && stage !== 'gest' ? '1' : '0', normal: '0', mon: '0', att: '0', none: S.sow ? '1' : '0',
      stage: hsStage, stage2: stage === 'gest' ? 'Due ' + fmt(due) : stage === 'await' ? 'Waiting for pregnancy check' : '', inGest: stage === 'gest',
      chip: 'flex-shrink: 0; display: flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; border: 1px solid #E5E5E5; background: #F5F5F5; font-size: 12px; font-weight: 600; color: #737373',
      chipDot: 'width: 8px; height: 8px; border-radius: 999px; background: #A3A3A3', chipText: 'Not assessed',
      last: '—', follow: 'margin-top: 8px; display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 8px; background: #FAFAFA; font-size: 12px; font-weight: 500; color: #737373', followText: '● No health checks yet this cycle',
      signs: 'display: flex; align-items: center; gap: 8px; padding: 10px 16px; border-top: 1px solid #F5F5F5; background: #FAFAFA; font-size: 12px; color: #737373', signsDot: 'width: 8px; height: 8px; border-radius: 999px; background: #D4D4D4', signsText: 'Not assessed yet',
      next: S.healthPlanned ? fmt(addDays(S.today, 1)) + ', 8:00 AM · You' : 'Not planned yet', nextStyle: 'flex: 1; font-size: 14px; color: ' + (S.healthPlanned ? '#171717' : '#A3A3A3'),
      planLabel: S.healthPlanned ? 'Change' : 'Plan check', nextNote: S.healthPlanned ? 'It’s on your task list' : 'Plan when she should be checked next',
      viewBtn: 'flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 0; border: none; border-radius: 12px; background: #FAFAFA; color: #D4D4D4; font: 600 12px ' + F + '; cursor: not-allowed',
      assessLabel: 'Start Assessment',
    };
    void assessed;

    // Forms
    const kind = S.modal === 'boar' ? 'boar' : 'sow';
    const picked = S.form.idType;
    const t = picked ? ID_TEXT[picked] : null;
    const idBtn = (type) => 'display: flex; align-items: center; justify-content: center; gap: 6px; padding: 10px 8px; border-radius: 12px; font: 500 14px ' + F + '; cursor: pointer; ' + (picked === type ? 'border: 1px solid #10B981; background: #ECFDF5; color: #047857; ' : 'border: 1px solid ' + (S.form.tried ? '#F87171' : '#E5E5E5') + '; background: #FFFFFF; color: #525252; ') + (lit('idType') && !picked ? GLOW : '');
    const missing = [!picked ? 'How you identify them' : null].filter(Boolean);
    const rf = {
      title: kind === 'boar' ? 'Register Boar' : 'Register Sow', how: kind === 'boar' ? 'How do you identify him?' : 'How do you identify her?',
      sow: kind === 'sow', boar: kind === 'boar', tagStyle: idBtn('ear_tag'), notchStyle: idBtn('ear_notch'), nameStyle: idBtn('name'),
      typeErr: S.form.tried && !picked, picked: Boolean(picked), looks: picked === 'name', looksLabel: kind === 'boar' ? 'How he looks' : 'How she looks',
      idLabel: t ? t.label : kind === 'boar' ? 'Boar ID' : 'Sow ID',
      idText: !t ? 'Choose how you identify them first' : real ? 'e.g. ' + (t[kind] || '') : t[kind],
      idBox: 'padding: 12px 16px; border-radius: 12px; font-size: 14px; border: 1px solid ' + (t ? '#D4D4D4; background: #FFFFFF; color: ' + (real ? '#A3A3A3' : '#171717') : '#E5E5E5; background: #F5F5F5; color: #A3A3A3'),
      hint: t ? t.hint : '', pen: real || !t ? 'e.g. Pen 3, Cage B2' : kind === 'boar' ? '2' : '3',
      penBox: 'padding: 12px 16px; border: 1px solid #D4D4D4; border-radius: 12px; font-size: 14px; color: ' + (real || !t ? '#A3A3A3' : '#171717'),
      breed: kind === 'boar' ? 'Duroc' : 'Landrace', submit: kind === 'boar' ? 'Add Boar' : 'Register Sow',
      needOn: missing.length > 0, need: 'Still needed: ' + missing.join(', '), needStyle: 'margin: 0 0 8px; text-align: center; font-size: 12px; ' + (S.form.tried ? 'font-weight: 500; color: #DC2626' : 'color: #737373'),
    };
    const hmPrev = S.modal === 'heat' && S.heat.result ? checkStatus(br, S.today, { day, result: S.heat.result }).meaning : null;
    const hb = mBox(hmPrev);
    const mOn = (v) => (S.heat.method || '').split('+').includes(v);
    const hm = S.modal === 'heat' ? {
      sub: S.sow.id + ' · ' + (day >= 38 ? '2nd heat check' : '1st heat check') + ' · Day ' + day, date: fmt(S.today),
      results: (mOn('scan') ? [['no-heat', 'Scan: she is pregnant'], ['heat', 'Scan: not pregnant']] : [['no-heat', 'No signs of heat'], ['heat', 'Yes, she is in heat']]).map(([v, l]) => ({ label: l, onClick: act('heatResult', v), ...radio(S.heat.result === v) , style: radio(S.heat.result === v).style + (lit('heatResult') || lit('heatOpt:' + v) ? GLOW : '') + (S.heat.tried && !S.heat.result ? 'border-color: #F87171; ' : '') })),
      methods: [['back-pressure', 'Pressed on her back'], ['boar', 'Boar near her'], ['scan', 'Ultrasound scan']].map(([v, l]) => ({ label: l, onClick: act('heatMethod', v), ...radio(mOn(v)), style: radio(mOn(v)).style + (lit('heatMethod') || lit('heatMethod:' + v) ? GLOW : '') + (S.heat.tried && !S.heat.method ? 'border-color: #F87171; ' : '') })),
      scanEarly: mOn('scan') && day < 25,
      resultErr: S.heat.tried && !S.heat.result, methodErr: S.heat.tried && !S.heat.method,
      hasMeaning: Boolean(hmPrev), meaning: hmPrev ? hmPrev.text : '', box: (hb.box || '').replace('margin-top: 8px; ', ''), boxTitle: hb.title || '',
      mUp: Boolean(hmPrev && hmPrev.icon === 'up'), mCheck: Boolean(hmPrev && hmPrev.icon === 'check'), mBad: Boolean(hmPrev && hmPrev.tone === 'bad'),
    } : { results: [], methods: [] };
    // Confirm Pregnant / Not pregnant dialogs
    const confirmNote = S.modal === 'confirm' && c ? (c.checks.length === 0 ? 'No heat check is recorded for ' + S.sow.id + ' yet. Most farms confirm after she shows no heat on Day 18–24 and again on Day 38–45.' : c.phase === 'waiting-second' || c.phase === 'second-due' ? 'Likely pregnant — a 2nd heat check (from ' + short(c.windows.second.from) + ') makes it surer.' : '') : '';
    const red = S.modal === 'notPreg';
    const dg = S.modal === 'confirm' || red ? {
      green: !red, red, title: red ? 'Mark ' + S.sow.id + ' as not pregnant?' : 'Confirm ' + S.sow.id + ' is pregnant?',
      body: red ? 'She moves to Needs Rebreeding so you can breed her again. You can undo right after.' : 'Due ' + fmt(due) + '. Her farrowing reminders and pen plans start.',
      noteOn: Boolean(confirmNote), note: confirmNote,
      circle: 'flex-shrink: 0; display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 999px; ' + (red ? 'background: #FEE2E2; color: #DC2626' : 'background: #D1FAE5; color: #059669'),
      reasons: [['heat-seen', 'Heat seen'], ['other', 'Other reason']].map(([v, l]) => ({ label: l, onClick: act('npReason', v), ...radio(S.np === v, 'red') })),
      yes: red ? 'Not pregnant' : 'Confirm Pregnant', onYes: act(red ? 'npYes' : 'confirmYes'),
      yesStyle: 'flex: 1; padding: 12px 0; border: none; border-radius: 12px; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; background: ' + (red ? '#DC2626' : '#059669') + '; ' + (lit(red ? 'npYes' : 'confirmYes') ? GLOW : ''),
    } : { reasons: [] };
    const gap = hg ? hg.days : 0;
    const rb = hg ? {
      date: fmt(S.today), gap: gap === 0 ? 'The selected date is the same day as the unsuccessful attempt.' : gap === 1 ? 'The selected date is 1 day after the unsuccessful attempt.' : 'The selected date is ' + gap + ' days after the unsuccessful attempt.',
      gapStyle: 'margin: -4px 0 0; display: flex; align-items: flex-start; gap: 6px; font-size: 12px; color: ' + (gap < 18 ? '#B45309' : '#737373'),
    } : {};
    const hgv = hg ? {
      days: String(hg.days), chip: hg.chip, window: fmt(hg.from) + ' – ' + fmt(hg.to),
      chipStyle: 'flex-shrink: 0; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: ' + hg.chipBg + '; color: ' + hg.text + '; box-shadow: inset 0 0 0 1px ' + hg.chipRing,
      chipCard: 'margin-top: 6px; display: inline-flex; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 500; background: ' + hg.chipBg + '; color: ' + hg.text + '; box-shadow: inset 0 0 0 1px ' + hg.chipRing,
      dayStyle: 'font-size: 24px; font-weight: 700; color: ' + hg.text,
      fill: 'position: absolute; top: 0; bottom: 0; left: 0; border-radius: 999px; background: ' + hg.bar + '; width: ' + hg.progress + '%',
      marker: 'position: absolute; top: 50%; width: 14px; height: 14px; box-sizing: border-box; border-radius: 999px; border: 2px solid #FFFFFF; box-shadow: 0 1px 3px rgba(0,0,0,0.2); background: ' + hg.bar + '; left: ' + hg.progress + '%; transform: translate(-' + hg.progress + '%, -50%)',
      callout: 'margin: 8px 0 0; padding: 8px 10px; border-radius: 8px; font-size: 12px; font-weight: 500; background: ' + hg.callBg + '; color: ' + hg.callText, msg: hg.msg,
    } : {};
    // Toast (top right, like sonner)
    const tt = S.toast;
    const toastText = !tt ? '' : tt.text === 'confirm' ? 'Pregnancy confirmed — gestation tracking started.' : tt.text === 'moved' ? S.sow.id + ' moved to Needs Rebreeding.' : tt.text === 'rebreed' ? 'Rebreeding recorded — confirm pregnancy when ready.' : tt.text;
    const toast = tt ? {
      text: toastText, ok: tt.tone === 'success', info: tt.tone === 'info', undo: Boolean(tt.undo),
      style: 'position: absolute; top: 24px; right: 24px; z-index: 58; width: 356px; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 16px; border-radius: 8px; font-size: 13px; font-weight: 500; box-shadow: 0 4px 12px rgba(0,0,0,0.1); ' + (tt.tone === 'info' ? 'border: 1px solid #D3E0FD; background: #F0F8FF; color: #0973DC' : 'border: 1px solid #BFFCD9; background: #ECFDF3; color: #008A2E'),
    } : {};
    // Helper card
    const when = S.today === START ? 'Now' : 'Later · ' + fmt(S.today) + (br ? ' · Day ' + day : '');
    // Jump to a part: the list on the helper card.
    const nowPart = partNow(S);
    const partsList = PARTS.map(([key, title], i) => {
      const done = Boolean(S.parts && S.parts[key]);
      const cur = key === nowPart;
      return {
        n: String(i + 1), title, done, todo: !done, cur, onClick: act('jump', key),
        style: 'width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: none; border-radius: 10px; text-align: left; font-family: ' + (typeof F !== 'undefined' ? F : R) + '; cursor: pointer; ' + (cur ? 'background: #ECFDF5' : 'background: transparent'),
        num: 'display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 22px; height: 22px; border-radius: 999px; font-size: 11px; font-weight: 700; ' + (done ? 'background: #10B981; color: #FFFFFF' : cur ? 'background: #FFFFFF; color: #047857; box-shadow: inset 0 0 0 2px #10B981' : 'background: #F5F5F5; color: #737373'),
        text: 'flex: 1; font-size: 14px; font-weight: ' + (cur ? '700' : '500') + '; color: ' + (cur ? '#047857' : '#262626'),
      };
    });

    const coach = guide ? {
      when, lits, nextOn: lits.length > 0, partsOpen: Boolean(S.partsOpen), partsClosed: !S.partsOpen, parts: partsList, partsCount: partsList.filter((p) => p.done).length + ' of ' + PARTS.length + ' done', onParts: act('partsMenu'),
      title: guide.title, body: guide.body, tag: guide.tag || '', tagOn: Boolean(guide.tag), pop: 'pop-' + (lits.join('').length % 2 ? 'a' : 'b'),
      whenStyle: 'padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; ' + (S.today === START ? 'background: #ECFDF5; color: #047857' : 'background: #F5F5F5; color: #404040'),
      btnOn: Boolean(guide.skip || guide.done || guide.back || guide.act), btn: guide.act ? guide.actLabel : guide.done ? 'See summary' : guide.back ? guide.backLabel || 'Back to summary' : guide.skipLabel || '',
      backOn: (this.state.hist || []).some((x) => JSON.stringify({ ...x, toast: null, flash: null, modal: null }) !== JSON.stringify({ ...S, toast: null, flash: null, modal: null })) && !S.modal,
      onBtn: guide.act ? act(guide.act[0], guide.act[1]) : guide.done ? act('receipt') : guide.back ? act('back') : guide.skip ? act('skip', guide.skip) : undefined,
      // Skip to Day 18 / 38 and See summary glow: that's the next click.
      btnStyle: COACH_BTN + (guide.skip || guide.done || guide.act || (guide.back && guide.lits.length === 0) ? GLOW : ''),
    } : {};
    // Receipt
    const rc = br ? {
      rows: [
        ['Sow', S.sow.id + ' · Landrace'], ['Boar', S.boar.id + ' · Duroc'],
        ...(br.attempt > 1 ? [['First bred', fmt(br.first)], ['Rebred', fmt(br.date) + ' · Attempt ' + br.attempt]] : [['Bred on', fmt(br.date)]]),
        ['Pregnancy', br.confirmed ? 'Confirmed ' + short(br.confirmed) + ' · Day ' + diffDays(br.date, br.confirmed) : '—'],
        ['Status', 'In Gestation', '#10B981'], ['Due to farrow', fmt(due)],
      ].map(([k, v, d]) => ({ k, v, dot: d ? 'width: 8px; height: 8px; border-radius: 999px; background: ' + d : 'display: none' })),
      careDone: S.careDone, careTodo: !S.careDone, healthDone: S.healthDone, healthTodo: !S.healthDone,
    } : { rows: [] };
    const nothing = { awaiting: 'Nothing here right now.', rebreed: 'Nothing here right now.', after: 'No sows after farrowing right now.' }[S.view];

    // ---- Record Breeding pick lists, Vaccination & Care, Health Assessment ----
    const FONT = typeof F !== 'undefined' ? F : R;
    const bfx = S.modal === 'breed' ? breedFormVM(S, FONT, lit, GLOW, act) : { L: {}, A: {}, bfv: {} };
    Object.assign(L, bfx.L); Object.assign(A, bfx.A);
    const stageLine = stage === 'gest' ? 'Gestation Day ' + gday : stage === 'await' ? 'Bred · Day ' + day : 'Open';
    const asx = S.modal === 'assess' ? assessVM(S, FONT, act, lit, GLOW, stageLine, stage === 'gest' ? 'Expected Farrowing: ' + fmt(due) : '') : { qs: [], L: {} };
    Object.assign(L, asx.L || {}); A.submitAssess = act('submitAssess'); A.assessDone = act('assessDone'); A.fuSave = act('fuSave'); A.fuSchedule = act('fuSchedule');
    Object.assign(hs, { fresh: true, again: false, assessLabel: 'Start Assessment' }, healthCardVM(S));

    // Rebreed: Boar (optional) — "Same as before (…)" or a registered boar.
    if (S.modal === 'rebreed') {
      const same = 'Same as before (' + S.boar.id + ')';
      const one = S.boar.id + ' — Duroc';
      const optStyle = (on) => 'width: 100%; display: block; padding: 10px 12px; border: none; border-radius: 8px; text-align: left; font: 400 14px ' + FONT + '; cursor: pointer; ' + (on ? 'background: #ECFDF5; color: #047857; font-weight: 600' : 'background: #FFFFFF; color: #262626');
      Object.assign(rb, {
        boarText: S.rbBoar === 'other' ? one : same, open: Boolean(S.rbOpen),
        opts: [{ label: same, onClick: act('rbPick', 'same'), style: optStyle(S.rbBoar !== 'other') }, { label: one, onClick: act('rbPick', 'other'), style: optStyle(S.rbBoar === 'other') }],
      });
    }

    // Farrowing & weaning, Pregnancy lost
    const fwx = fwVM(S, FONT, act, lit, GLOW);
    Object.assign(L, fwx.L); Object.assign(A, fwx.A);
    // Caretaker & tasks
    const tmx = teamVM(S, FONT, act, lit, GLOW);
    const planCheckMine = A.planCheck;
    Object.assign(L, tmx.L); Object.assign(A, tmx.A);
    if (S.side !== 'team') A.planCheck = planCheckMine;
    if (tmx.tm.checkNext) Object.assign(hs, { next: tmx.tm.checkNext, nextStyle: 'flex: 1; font-size: 14px; color: #171717', planLabel: 'Change', nextNote: tmx.tm.checkNote });
    Object.assign(pc, pcExtra(S, c, br, unsuccessful, hg));
    const hc = healthCard2(S, { stage, day, gday, due, unsuccessful, phone: false, F: FONT });
    const nb = nextCheckBox(Boolean(S.team && S.team.check), hs.next, S.healthPlanned ? hs.nextNote : '', Boolean(S.healthPlanned), false);
    const careGroup = S.careGroup || 'gest';
    const inGroup = Boolean(S.sow) && (careGroup === 'gest') === (stage === 'gest');
    const pctNum = br ? Math.round((Math.min(day, GESTATION) / GESTATION) * 100) : 0;
    const crx = stage === 'gest' ? careVM(S, due, S.today, FONT, act, lit, GLOW) : { cols: [], summary: '' };
    const stageColor = stage === 'gest' ? '#059669' : stage === 'await' ? '#D97706' : '#2563EB';
    const tabBtn = (on) => 'padding: 10px 20px; border: none; border-radius: 10px; font: 500 16px ' + FONT + '; cursor: pointer; ' + (on ? 'background: #FFFFFF; color: #171717; box-shadow: 0 1px 2px rgba(0,0,0,0.06)' : 'background: transparent; color: #737373');
    const cr = {
      ...crx, nGest: stage === 'gest' ? '1' : '0', nOpen: S.sow && stage !== 'gest' ? '1' : '0',
      groupGest: tabBtn(careGroup === 'gest'), groupOpen: tabBtn(careGroup === 'open'),
      showSow: inGroup, noneInGroup: !inGroup,
      stageText: stage === 'gest' ? 'In Gestation' : stage === 'await' ? 'Awaiting Check' : 'Open', stageDay: stage === 'gest' ? '· Day ' + gday : stage === 'await' ? '· Day ' + day : '',
      stageStyle: 'display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 500; color: ' + stageColor,
      stageDot: 'width: 8px; height: 8px; border-radius: 999px; background: ' + stageColor,
      stageDayStyle: 'font-size: 14px; color: ' + stageColor,
      midLabel: 'font-weight: 600; color: #059669',
      barFill: 'position: absolute; top: 0; bottom: 0; left: 0; border-radius: 999px; background: linear-gradient(90deg, #34D399, #059669); width: ' + pctNum + '%',
      barKnob: 'position: absolute; top: 50%; left: ' + pctNum + '%; width: 10px; height: 10px; box-sizing: border-box; transform: translate(-50%, -50%); border-radius: 999px; border: 2px solid #059669; background: #FFFFFF',
    };
    const careOpenX = inGroup && stage === 'gest';
    const careLockedX = inGroup && stage !== 'gest';
    const applyAsk = S.modal === 'applyAsk';
    const dgx = applyAsk ? {
      green: false, red: false, cal: true, title: 'Apply Recommended Schedule?', body: 'This will add the recommended vaccination, medication, and practice records to this cycle.',
      noteOn: false, note: '', reasons: [],
      circle: 'flex-shrink: 0; display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 999px; background: #D1FAE5; color: #059669',
      yes: 'Apply Schedule', onYes: act('applyYes'),
      yesStyle: 'flex: 1; min-height: 44px; padding: 12px 0; border: none; border-radius: 12px; color: #FFFFFF; font: 600 14px ' + FONT + '; cursor: pointer; background: #059669; ' + (lit('applyYes') ? GLOW : ''),
    } : { ...dg, cal: false };
    return withDefaults({
      ...tour,
      pDash: page === 'dash', pSows: page === 'sows', pBreed: page === 'breed', pCare: page === 'care', pHealth: page === 'health', mTeam: false, fx: fwx.fx, mPenBack: S.modal === 'penBack', mSold: S.modal === 'sold', mFarrowRes: S.modal === 'farrowRes', mAsk: S.modal === 'penAsk' || S.modal === 'farrowAsk', mRebreedAsk: S.modal === 'rebreedAsk', mWean: S.modal === 'wean', mLost: S.modal === 'lost', pTeam: page === 'team', tm: tmx.tm, mInvite: S.modal === 'invite', mHeatGive: S.modal === 'heatGive', mFarrowGive: S.modal === 'farrowGive', mGive: S.modal === 'give', mPlanCheck: S.modal === 'planCheck',
      practice, A, L, h,
      countLine: (S.sow ? '1 sow active' : '0 sows active') + (S.boar ? ' · 1 boar' : ''),
      onSowsTab: S.sowsTab === 'sows', onBoarsTab: S.sowsTab === 'boars',
      searchText: S.sowsTab === 'boars' ? 'Search by boar ID, name or pen...' : 'Search by sow ID, name or pen...',
      st: { lact: stage === 'lact' ? '1' : '0', gest: stage === 'gest' ? '1' : '0', await: stage === 'await' ? '1' : '0', open: S.sow && stage === 'open' ? '1' : '0', total: S.sow ? '1' : '0', boars: S.boar ? '1' : '0' },
      noSow: !S.sow, hasSow: Boolean(S.sow), noBoar: !S.boar, hasBoar: Boolean(S.boar),
      sowTabs, sowInTab: sowTab === stage, sowNotInTab: Boolean(S.sow) && sowTab !== stage,
      sowTabEmpty: { gest: 'No sows in gestation.', await: 'No sows waiting for a pregnancy check.', lact: 'No sows after farrowing right now.', open: 'No open sows.' }[sowTab],
      sc, bc, pc, gc, hg: hgv, rb, hs, hc, nb, rf, hm, dg, toast, coach, rc,
      viewTabs, viewHintOn: S.view !== 'gestation', viewHintOff: S.view === 'gestation',
      viewHint: { awaiting: 'Bred and waiting for her heat checks — confirm her pregnancy or mark it unsuccessful.', rebreed: 'Her breeding didn’t take — breed her again.', after: 'Sows nursing a litter, from farrowing until weaning.' }[S.view] || '',
      showPending, showGest, showNoGest: S.view === 'gestation' && stage !== 'gest', showNothing: S.view !== 'gestation' && !showPending && !fwx.fx.showAfter, nothingText: nothing || '',
      careLocked: Boolean(S.sow) && stage !== 'gest', careOpen: stage === 'gest', careTodoList: !S.careApplied, careRows,
      careLockedText: 'Planning opens once the pregnancy is confirmed.',
      bf: { date: fmt(S.today), due: fmt(addDays(S.today, GESTATION)) },
      mReg: S.modal === 'sow' || S.modal === 'boar', mBreed: S.modal === 'breed', mHeat: S.modal === 'heat', mDialog: S.modal === 'confirm' || red, mRebreed: S.modal === 'rebreed',
      toastOn: Boolean(tt), coachOn: Boolean(guide), showReceipt: practice && S.receipt,
      bfv: bfx.bfv, cr, as: asx, rc: receiptVM(S, act, GLOW, FONT), dg: dgx, careOpen: careOpenX, careLocked: careLockedX,
      careTodoList: Boolean(cr.canApply), mAssess: S.modal === 'assess', mDialog: S.modal === 'confirm' || red || applyAsk,
    });
  }
}
// Values the pages read when the practice isn't running.
const EMPTY = {
  pSows: false, pBreed: false, pCare: false, pHealth: false, practice: false, A: {}, L: {}, h: {},
  countLine: '', onSowsTab: true, onBoarsTab: false, searchText: '', st: {}, noSow: true, hasSow: false, noBoar: true, hasBoar: false,
  sowTabs: [], sowInTab: false, sowNotInTab: false, sowTabEmpty: '', sc: {}, bc: {}, pc: { fills: [], rows: [], list: [] }, gc: {}, hg: {}, rb: {}, hs: {}, hc: { tabs: [] }, nb: {}, rf: {}, hm: { results: [], methods: [] }, dg: { reasons: [] }, toast: {}, coach: {}, rc: { rows: [] },
  viewTabs: [], viewHintOn: false, viewHintOff: false, viewHint: '', showPending: false, showGest: false, showNoGest: false, showNothing: false, nothingText: '',
  careLocked: false, careOpen: false, careTodoList: false, careRows: [], careLockedText: '', bf: {},
  mPenBack: false, mSold: false, mReg: false, mBreed: false, mHeat: false, mDialog: false, mRebreed: false, toastOn: false, coachOn: false, showReceipt: false,
};

return Component
}
