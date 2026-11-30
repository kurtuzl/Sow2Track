// Round 2 on top of make.cjs: end-screen buttons, even "next" buttons,
// and two new practice situations (Ultrasound scan, Piglets sold).
const fs = require('fs')
const dir = __dirname + '/project/'
let s = fs.readFileSync(dir + 'Main.dc.html', 'utf8')
const one = (a, b) => {
  const n = s.split(a).length - 1
  if (n !== 1) throw new Error(n + 'x: ' + a.slice(0, 90))
  s = s.replace(a, () => b)
}

// ---- 1. End screen: Create my farm / Back to sign in ----
one('<button type="button" class="btn" onClick="{{h.goReal}}" style="{{rc.realStyle}}">Register my real sow</button>',
  '<button type="button" class="btn" onClick="{{exitDemo}}" style="{{rc.realStyle}}">Create my farm</button>')
one('<button type="button" class="btn" onClick="{{h.goHome}}" style="flex: 1; padding: 12px 8px; border: 1px solid #D4D4D4; border-radius: 12px; background: #FFFFFF; color: #262626; font: 600 14px Inter, system-ui, sans-serif; white-space: nowrap; cursor: pointer">Go to my Dashboard</button>',
  '<button type="button" class="btn" onClick="{{exitDemo}}" style="flex: 1; padding: 12px 8px; border: 1px solid #D4D4D4; border-radius: 12px; background: #FFFFFF; color: #262626; font: 600 14px Inter, system-ui, sans-serif; white-space: nowrap; cursor: pointer">Back to sign in</button>')
one('<p style="margin: 6px 0 0; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 13px; color: rgba(255,255,255,0.85)"><span style="padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.18); color: #FFFFFF; font-size: 11px; font-weight: 600">Practice</span>Nothing was saved</p>',
  '<p style="margin: 6px 0 0; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 13px; color: rgba(255,255,255,0.85)"><span style="padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.18); color: #FFFFFF; font-size: 11px; font-weight: 600">Demo</span>Nothing was saved · ready for your own farm?</p>')

// ---- 2. "What you can do next": all buttons one width ----
one("const btn = (on) => 'flex-shrink: 0; padding: 8px 12px; border-radius: 10px;",
  "const btn = (on) => 'flex-shrink: 0; width: 142px; box-sizing: border-box; text-align: center; padding: 8px 10px; border-radius: 10px;")

// ---- 3. Two new situations ----
one("  { key: 'attention', title: 'Health: Needs Attention', desc: 'Call the vet · recheck tomorrow', tag: 'Situation · Needs Attention', risk: 'high' },\n];",
  "  { key: 'attention', title: 'Health: Needs Attention', desc: 'Call the vet · recheck tomorrow', tag: 'Situation · Needs Attention', risk: 'high' },\n" +
  "  { key: 'scan', title: 'Ultrasound scan', desc: 'Scan says pregnant → Confirm Pregnant', tag: 'Situation · Ultrasound scan' },\n" +
  "  { key: 'sold', title: 'Piglets sold', desc: 'Weaning → her pen → piglets sold', tag: 'Situation · Piglets sold' },\n];")
one("  if (sc === 'notPreg') return Boolean(s.br && s.br.attempt >= 2);",
  "  if (sc === 'notPreg') return Boolean(s.br && s.br.attempt >= 2);\n" +
  "  if (sc === 'scan') return Boolean(s.br && s.br.status === 'gestation' && !s.modal);\n" +
  "  if (sc === 'sold') return Boolean(s.br && s.br.sold && !s.modal);")
// the list: icon + dot
one("const dot = { litterLost: '#EC4899', lost: '#DC2626', notPreg: '#EF4444', normal: '#10B981', monitor: '#F59E0B', attention: '#DC2626' }[x.key];",
  "const dot = { litterLost: '#EC4899', lost: '#DC2626', notPreg: '#EF4444', normal: '#10B981', monitor: '#F59E0B', attention: '#DC2626', scan: '#10B981', sold: '#EC4899' }[x.key];\n      const heatIcon = ['notPreg', 'lost', 'litterLost', 'scan', 'sold'].includes(x.key);")
one("heat: x.key === 'notPreg' || x.key === 'lost' || x.key === 'litterLost', health: x.key !== 'notPreg' && x.key !== 'lost' && x.key !== 'litterLost',",
  "heat: heatIcon, health: !heatIcon,")
// starting each one
one("      if (arg === 'lost') return { ...base, scenario: 'lost', side: null, page: 'breed', view: 'gestation' };",
  "      if (arg === 'lost') return { ...base, scenario: 'lost', side: null, page: 'breed', view: 'gestation' };\n" +
  "      if (arg === 'scan') {\n" +
  "        return { ...base, scenario: 'scan', side: null, page: 'breed', view: 'awaiting', today: addDays(START, 28),\n" +
  "          br: { date: START, first: START, attempt: 1, status: 'pending', checks: [] } };\n" +
  "      }\n" +
  "      if (arg === 'sold') {\n" +
  "        const due = addDays(base.br.date, GESTATION);\n" +
  "        return { ...base, scenario: 'sold', side: null, page: 'breed', view: 'after', today: addDays(due, 30), careApplied: true, br: { ...base.br, status: 'farrowed' }, backPen: null, soldCount: '',\n" +
  "          fw: { cleaned: addDays(due, -10), moved: addDays(due, -7), done: ['Deworming', 'Antibiotic Injection'], doneBefore: addDays(due, -10), farrowed: { date: due, ...LITTER }, weaned: null, dash: true } };\n" +
  "      }")
// new actions
one("    case 'side': return { ...n, receipt: false, side: arg, page: arg, drawer: false };",
  "    case 'penBackPick': return { ...n, backPen: arg };\n" +
  "    case 'penBackYes': if (!s.backPen) return n; return { ...n, modal: null, sow: { ...s.sow, pen: s.backPen }, toast: { text: s.sow.id + ' moved back to Pen ' + s.backPen, tone: 'ok' } };\n" +
  "    case 'soldSkip': return { ...n, today: addDays(s.today, 15) };\n" +
  "    case 'openSold': return { ...n, modal: 'sold', soldCount: '' };\n" +
  "    case 'soldCount': return { ...n, soldCount: '10' };\n" +
  "    case 'soldYes': if (!s.soldCount) return n; return { ...n, modal: null, br: { ...s.br, sold: { count: 10, date: s.today } }, toast: { text: '10 piglets sold · their care plans are closed', tone: 'ok' } };\n" +
  "    case 'side': return { ...n, receipt: false, side: arg, page: arg, drawer: false };")
// after weaning in this situation, ask her pen
one("      return { ...n, modal: null, br: { ...s.br, status: 'weaned', endReason: s.weanReason }, fw: setF({ weaned: s.today }),",
  "      return { ...n, modal: s.scenario === 'sold' ? 'penBack' : null, backPen: null, br: { ...s.br, status: 'weaned', endReason: s.weanReason }, fw: setF({ weaned: s.today }),")
// the helper card for both
one("  if (sit && sit.key === 'notPreg' && s.modal === 'heat' && !s.heat.result)",
  "  if (sit && sit.key === 'scan') {\n" +
  "    const scanned = (s.heat.method || '').split('+').includes('scan');\n" +
  "    if (s.modal === 'heat') return !scanned ? g('She was scanned', 'Under “How did you check?”, pick Ultrasound scan. It is picked on its own.', ['heatMethod:scan']) : !s.heat.result ? g('What did the scan show?', 'Pick “Scan: she is pregnant”.', ['heatOpt:no-heat']) : g('Save it', tap + ' Save check.', ['saveHeat']);\n" +
  "    if (s.modal === 'confirm') return g('Confirm it', tap + ' Confirm Pregnant. She moves to In Gestation.', ['confirmYes']);\n" +
  "    if (s.page !== 'breed') return g('Go to Breeding & Farrowing', tap + ' Breeding & Farrowing in the menu.', ['nav:breed']);\n" +
  "    if (s.view !== 'awaiting') return g('Open Awaiting Check', tap + ' the Awaiting Check tab.', ['view:awaiting']);\n" +
  "    if (!s.br.checks.length) return g('Day 28: she was scanned', 'Some farms scan instead of watching for heat. Record it like a heat check: ' + tap.toLowerCase() + ' Record heat check.', ['heat']);\n" +
  "    return g('The scan says pregnant', 'You can confirm her now. ' + tap + ' Confirm Pregnant.', ['confirm']);\n" +
  "  }\n" +
  "  if (sit && sit.key === 'sold') {\n" +
  "    if (s.modal === 'wean') return !s.weanReason ? g('Wean her piglets', 'They are 30 days old today. Pick “Weaned”.', ['weanOpt:weaned']) : !s.weanCount ? g('How many were weaned?', tap + ' the box: 10 of her 11 piglets were weaned.', ['weanCount']) : g('Save it', tap + ' Save.', ['weanYes']);\n" +
  "    if (s.modal === 'penBack') return !s.backPen ? g('Back to her pen', 'She leaves the farrowing pen. Pick Pen 3, the pen she came from.', ['penBack:3']) : g('Save it', tap + ' Save. Her pen changes on her card.', ['penBackYes']);\n" +
  "    if (s.modal === 'sold') return !s.soldCount ? g('How many were sold?', tap + ' the box: all 10 weaned piglets were sold.', ['soldCount']) : g('Save it', tap + ' Save.', ['soldYes']);\n" +
  "    if (s.br.status === 'weaned' && s.today === s.fw.weaned) return g('Two weeks later', 'The weaned piglets grow, then you sell them. Let’s skip ahead.', [], { act: ['soldSkip'], actLabel: 'Skip 15 days' });\n" +
  "    if (s.br.status === 'weaned') return g('Piglets sold', 'In the app, her weaned litter has a Piglets sold button. Try it here.', [], { act: ['openSold'], actLabel: 'Piglets sold' });\n" +
  "    if (s.page !== 'breed') return g('Go to Breeding & Farrowing', tap + ' Breeding & Farrowing in the menu.', ['nav:breed']);\n" +
  "    if (s.view !== 'after') return g('Open After Farrowing', tap + ' the After Farrowing tab.', ['view:after']);\n" +
  "    return g('Day 30: weaning day', 'Her piglets are 30 days old. ' + tap + ' Record weaning.', ['weanBtn']);\n" +
  "  }\n" +
  "  if (sit && sit.key === 'notPreg' && s.modal === 'heat' && !s.heat.result)")
one("      attention: 'You called the vet and planned a recheck for tomorrow. Her card shows the follow-up.',",
  "      attention: 'You called the vet and planned a recheck for tomorrow. Her card shows the follow-up.',\n" +
  "      scan: 'The scan said pregnant, so you confirmed her. She is In Gestation and her due date is set.',\n" +
  "      sold: 'She went back to Pen 3 and her 10 piglets were sold. Their care plans are closed, and she is Open for her next breeding.',")
// helper's "next step" button for the new lit keys
one("    if (k === 'heatMethod') return press(v.hm.methods[0].onClick);",
  "    if (k === 'heatMethod') return press(v.hm.methods[0].onClick);\n" +
  "    if (k === 'heatMethod:scan') return press(v.hm.methods[2].onClick);\n" +
  "    if (k === 'heatOpt:no-heat') return press(v.hm.results[0].onClick);\n" +
  "    if (k.startsWith('penBack:')) return press(v.fx.pbOpts[0].onClick);\n" +
  "    if (k === 'penBackYes' || k === 'soldYes' || k === 'soldCount') return press(v.A[k]);")


fs.writeFileSync(dir + 'Main.dc.html', s)
console.log('round 2 ok')
