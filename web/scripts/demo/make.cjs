// Builds project/Main.dc.html from the old Web board (Main.orig.html):
// adds the login page with "Try the demo" in front and updates old parts.
const fs = require('fs')
const dir = __dirname + '/project/'
let s = fs.readFileSync(dir + 'Main.orig.html', 'utf8')
const one = (a, b) => {
  const n = s.split(a).length - 1
  if (n !== 1) throw new Error(n + 'x: ' + a.slice(0, 80))
  s = s.replace(a, () => b)
}
const all = (a, b) => { if (!s.includes(a)) throw new Error('none: ' + a); s = s.split(a).join(b) }

const LOGO = '/_blob/a0373167f1e0a1306e1c6eeec52414ed'
const PIG = '/_blob/8e4f37bc46b6c6254908b0a17eb9a09a'
const BG = '/_blob/fd0d579f37bee90cea311922d3477ba9'
const F = 'Inter, system-ui, sans-serif'

all('/_blob/a82b460053840f5d393d95be99505ba7', LOGO)
one('<title>Owner onboarding tour on the website</title>', '<title>Web login demo, step by step</title>')
one('html,body{margin:0;overflow:hidden}', 'html,body{margin:0;overflow:hidden}\n.lgbg{background:url(' + BG + ') center 65%/cover}\n@keyframes lgIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}')

// ---- Start on the login page ----
one("this.state = { step: 0, mode: 'ready', sim: null };", "this.state = { step: 0, mode: 'login', sim: null };")
one("back: () => set(step <= 1 ? { step: 0, mode: 'ready' } : { step: step - 1 }),", "back: () => set(step <= 1 ? { step: 0, mode: 'tour' } : { step: step - 1 }),")
one("restart: () => set({ step: 0, mode: 'ready', sim: null }),",
  "restart: () => set({ step: 0, mode: 'tour', sim: null }),\n" +
  "      loginOn: mode === 'login', tryDemo: () => set({ mode: 'tour', step: 0, sim: null, hist: [] }),\n" +
  "      exitDemo: () => set({ mode: 'login', step: 0, sim: null, hist: [] }),")

// ---- Today ----
one("const START = '2026-10-24';", "const START = '2026-11-30';")
one("'Saturday, October 24, 2026',", "'Monday, November 30, 2026',")

// ---- Tour words: a demo farm, and what changed in the app ----
one("{ center: true, title: 'Welcome, Juan!', body: 'Your farm, Dela Cruz Piggery, is ready. This short tour shows you where things are.' },",
  "{ center: true, title: 'Welcome to the Sow2Track demo!', body: 'This is Dela Cruz Piggery, a pretend farm. This short tour shows you where things are. Nothing you do here is saved.' },")
one("note: 'Name each one by ear tag, ear notch or name' },",
  "note: 'Name each one by ear tag, ear notch or name, and add her pen. On a big farm, use Pen and Group by pen to find her fast.' },")
one("body: 'The app tells you when to check her for heat. No heat? Click Confirm Pregnant.",
  "body: 'The app tells you when to check her for heat: press her back, use the boar, or both. You can also record an ultrasound scan. No heat? Click Confirm Pregnant.")
one("When she gives birth, click Farrowed.', chips: chips([\"Mark as cleaned\",\"Mark as moved\",\"Farrowed\",\"Record weaning\"]), note: 'Weaning is planned 30 days after she gives birth' },",
  "When she gives birth, click Farrowed. At weaning, pick the pen she goes back to.', chips: chips([\"Mark as cleaned\",\"Mark as moved\",\"Farrowed\",\"Record weaning\",\"Piglets sold\"]), note: 'Weaning is planned 30 days after she gives birth' },")
one("If she needs monitoring or attention, everyone is told right away.', chips: chips([\"Start Assessment\"]),",
  "If she needs monitoring or attention, everyone is told right away. Use the search or Health issues to find sows with problems.', chips: chips([\"Start Assessment\",\"Health issues\"]),")
one("{ center: true, done: true, title: 'You’re ready!', body: 'Try a practice cycle first: add a sow and a boar, record a breeding and confirm she is pregnant. Nothing is saved.' },",
  "{ center: true, done: true, title: 'You’ve seen the tour!', body: 'Now try it yourself: add a sow and a boar, record a breeding and confirm she is pregnant. Nothing is saved.' },")
// The tour card's back-to-start text
const seeAgain = s.match(/<p style="margin: 4px 0 0; font-size: 12px; color: #737373">See this tour again[^\n]*<\/p>/)
if (!seeAgain) throw new Error('see again')
one(seeAgain[0], '<p style="margin: 6px 0 0; font-size: 12px; color: #737373">Ready for your own farm? <button type="button" class="btn" onClick="{{exitDemo}}" style="padding: 0; border: none; background: transparent; color: #047857; font: 600 12px ' + F + '; cursor: pointer">Create an account</button> · <button type="button" class="btn" onClick="{{exitDemo}}" style="padding: 0; border: none; background: transparent; color: #047857; font: 600 12px ' + F + '; cursor: pointer">Back to sign in</button></p>')

// ---- Top bar: Demo farm + Create account + Exit demo ----
const bell = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#525252" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.268'
one(bell, '<div style="display: flex; align-items: center; gap: 10px">' +
  '<span style="display: flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; background: #FEF3C7; color: #92400E; font-size: 12px; font-weight: 600; white-space: nowrap"><span style="width: 7px; height: 7px; border-radius: 999px; background: #F59E0B"></span>Demo farm · nothing is saved</span>' +
  '<button type="button" class="btn" onClick="{{exitDemo}}" style="height: 32px; padding: 0 12px; border: none; border-radius: 10px; background: #059669; color: #FFFFFF; font: 600 13px ' + F + '; white-space: nowrap; cursor: pointer">Create an account</button>' +
  '<button type="button" class="btn" onClick="{{exitDemo}}" style="height: 32px; display: flex; align-items: center; gap: 5px; padding: 0 12px; border: 1px solid #E5E5E5; border-radius: 10px; background: #FFFFFF; color: #404040; font: 600 13px ' + F + '; white-space: nowrap; cursor: pointer"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 17 5-5-5-5"></path><path d="M21 12H9"></path><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path></svg>Exit demo</button>' +
  '<span style="width: 1px; height: 22px; background: #E5E5E5"></span>' + bell)
one('</svg>\n</header>', '</svg></div>\n</header>')

// ---- Heat check: Ultrasound scan, pressing + boar together ----
one("case 'heatMethod': return { ...n, heat: { ...s.heat, method: arg } };",
  "case 'heatMethod': {\n" +
  "      // Pressing and the boar can be picked together; a scan stands alone.\n" +
  "      let m = (s.heat.method || '').split('+').filter(Boolean);\n" +
  "      if (m.includes(arg)) m = m.filter((x) => x !== arg);\n" +
  "      else m = arg === 'scan' ? ['scan'] : [...m.filter((x) => x !== 'scan'), arg];\n" +
  "      return { ...n, heat: { ...s.heat, method: m.length ? m.join('+') : null } };\n" +
  "    }")
one("    const hm = S.modal === 'heat' ? {", "    const mOn = (v) => (S.heat.method || '').split('+').includes(v);\n    const hm = S.modal === 'heat' ? {")
one("results: [['no-heat', 'No signs of heat'], ['heat', 'Yes, she is in heat']].map(",
  "results: (mOn('scan') ? [['no-heat', 'Scan: she is pregnant'], ['heat', 'Scan: not pregnant']] : [['no-heat', 'No signs of heat'], ['heat', 'Yes, she is in heat']]).map(")
const mline = s.match(/methods: \[\['back-pressure', 'Pressed on her back'\], \['boar', 'Boar near her'\]\]\.map\([^\n]*/)[0]
one(mline, mline.replace("[['back-pressure', 'Pressed on her back'], ['boar', 'Boar near her']]", "[['back-pressure', 'Pressed on her back'], ['boar', 'Boar near her'], ['scan', 'Ultrasound scan']]").split('radio(S.heat.method === v)').join('radio(mOn(v))') +
  "\n      scanEarly: mOn('scan') && day < 25,")
one('<sc-if value="{{hm.methodErr}}" hint-placeholder-val="{{false}}">',
  '<p style="margin: 6px 0 0; font-size: 12px; color: #737373">Pressing and the boar can be picked together. A scan is on its own.</p>\n' +
  '<sc-if value="{{hm.scanEarly}}" hint-placeholder-val="{{false}}"><p style="margin: 8px 0 0; padding: 8px 12px; border-radius: 10px; border: 1px solid #FDE68A; background: #FFFBEB; font-size: 12px; color: #92400E">A scan before Day 25 may not be accurate.</p></sc-if>\n' +
  '<sc-if value="{{hm.methodErr}}" hint-placeholder-val="{{false}}">')

// ---- The login page (copied from the real Web login) + Try the demo ----
const icon = (d, c) => '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="' + c + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'
const field = (label, extra, ic, ph) => '<div style="margin-top: 12px"><div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 5px"><span style="font-size: 12.5px; font-weight: 600; color: #404040">' + label + '</span>' + extra + '</div><div style="height: 40px; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 0 12px; border: 1px solid #D4D4D4; border-radius: 11px; background: #FFFFFF">' + ic + '<span style="font-size: 14px; color: #A3A3A3">' + ph + '</span></div></div>'
const login = `
<sc-if value="{{loginOn}}" hint-placeholder-val="{{false}}">
<div style="position: absolute; inset: 0; z-index: 90; overflow: hidden; font-family: ${F}">
<div class="lgbg" style="position: absolute; inset: -8px; filter: blur(2px) brightness(0.95)"></div>
<div style="position: absolute; inset: 0; background: rgba(4,120,87,0.2)"></div>
<div style="position: absolute; right: 18px; top: 14px; display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: rgba(255,255,255,0.92); box-shadow: 0 1px 3px rgba(0,0,0,0.15)"><span style="padding: 4px 11px; border-radius: 999px; background: #047857; color: #FFFFFF; font-size: 12px; font-weight: 600">EN</span><span style="padding: 4px 11px; font-size: 12px; font-weight: 600; color: #525252">TL</span></div>
<div style="position: relative; height: 100%; display: flex; align-items: center; justify-content: center">
<div style="width: 380px; overflow: hidden; border-radius: 22px; background: #FFFFFF; box-shadow: 0 0 0 1px rgba(4,30,22,0.04), 0 2px 4px rgba(4,30,22,0.06), 0 32px 64px -24px rgba(4,30,22,0.55); animation: lgIn .5s ease both">
<div style="position: relative; overflow: hidden; border-radius: 0 0 50% 50% / 0 0 22px 22px; background: radial-gradient(130% 90% at 50% 20%, #12A87D 0%, #047857 50%, #053D2F 100%); padding: 22px 22px 28px; text-align: center; color: #FFFFFF">
<span style="margin: 0 auto 8px; width: 54px; height: 54px; border-radius: 999px; background: rgba(255,255,255,0.95); display: flex; align-items: center; justify-content: center"><img src="${PIG}" alt="" style="width: 80%"></span>
<h1 style="margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.2px">Welcome Back</h1>
<p style="margin: 4px 0 0; font-size: 12.5px; color: rgba(255,255,255,0.85)">Sign in to Sow2Track</p>
</div>
<div style="padding: 2px 26px 18px">
${field('Email', '', icon('<rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>', '#A3A3A3'), 'you@farm.com')}
${field('Password', '<span style="font-size: 12px; font-weight: 600; color: #047857">Forgot password?</span>', icon('<rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>', '#A3A3A3'), '••••••••')}
<div style="margin-top: 14px; height: 42px; display: flex; align-items: center; justify-content: center; border-radius: 11px; background: #059669; color: #FFFFFF; font-size: 14px; font-weight: 600">Sign In</div>
<p style="margin: 10px 0 0; text-align: center; font-size: 12.5px; color: #737373">New farm owner? <span style="font-weight: 600; color: #047857">Create an account</span></p>
<div style="margin: 12px 0 10px; display: flex; align-items: center; gap: 10px; font-size: 11.5px; color: #A3A3A3"><span style="flex: 1; height: 1px; background: #ECECEC"></span>or<span style="flex: 1; height: 1px; background: #ECECEC"></span></div>
<button type="button" class="btn" onClick="{{tryDemo}}" style="position: relative; width: 100%; height: 42px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1.5px solid #6EE7B7; border-radius: 11px; background: #ECFDF5; color: #065F46; font: 600 14px ${F}; cursor: pointer; animation: glow 2.2s ease-in-out infinite"><span style="width: 22px; height: 22px; border-radius: 999px; background: #059669; display: flex; align-items: center; justify-content: center"><svg width="11" height="11" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true"><path d="M7 4v16l13-8z"></path></svg></span>Try the demo<span style="font-weight: 500; font-size: 12px; color: #047857">· no account needed</span></button>
<p style="margin: 12px 0 0; display: flex; align-items: flex-start; gap: 8px; padding: 9px 12px; border-radius: 11px; background: #FAFAFA; font-size: 11.5px; line-height: 1.45; color: #525252">${icon('<rect x="5" y="2" width="14" height="20" rx="2"></rect><path d="M12 18h.01"></path>', '#059669')}Caretaker? Use the Sow2Track app on your Android phone.</p>
</div>
<div style="display: flex; justify-content: center; gap: 4px; padding: 8px; border-top: 1px solid #F5F5F5; background: #FAFAFA; font-size: 12px; font-weight: 500; color: #404040"><span style="padding: 6px 10px">Features</span><span style="padding: 6px 10px">Roles</span><span style="padding: 6px 10px">How to use</span></div>
</div>
</div>
</div>
</sc-if>
`
one('<sc-if value="{{readyOn}}" hint-placeholder-val="{{true}}">', login + '<sc-if value="{{readyOn}}" hint-placeholder-val="{{false}}">')

fs.writeFileSync(dir + 'Main.dc.html', s)
const js = s.split('data-dc-script data-props=')[1].split('>').slice(1).join('>').split('</script>')[0]
new Function('DCLogic', js + '\nreturn Component')
console.log('ok', s.length)
