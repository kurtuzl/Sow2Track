// Round 3: the two windows for the "Piglets sold" situation, scan glow.
const fs = require('fs')
const dir = __dirname + '/project/'
let s = fs.readFileSync(dir + 'Main.dc.html', 'utf8')
const one = (a, b) => {
  const n = s.split(a).length - 1
  if (n !== 1) throw new Error(n + 'x: ' + a.slice(0, 90))
  s = s.replace(a, () => b)
}
const NL = '\n'

one("(lit('heatMethod') ? GLOW : '')", "(lit('heatMethod') || lit('heatMethod:' + v) ? GLOW : '')")

const vm = [
  "  if (S.modal === 'penBack') {",
  "    fx.pbSub = S.sow.id + ' · weaned today · she leaves the farrowing pen';",
  "    fx.pbOpts = [['3', 'Pen 3', 'her pen before farrowing'], ['1', 'Pen 1', ''], ['2', 'Pen 2', '']].map(([v, l, note]) => { const r = radio(S.backPen === v); return { ...r, label: l, note, onClick: act('penBackPick', v), style: 'display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px; font: 500 14px ' + F + '; cursor: pointer; ' + (S.backPen === v ? 'border: 1px solid #10B981; background: #ECFDF5; color: #047857; ' : 'border: 1px solid #E5E5E5; background: #FFFFFF; color: #404040; ') + (lit('penBack:' + v) ? GLOW : '') }; });",
  "    put('penBackYes', 'flex: 1; padding: 10px 16px; border: none; border-radius: 12px; background: ' + (S.backPen ? '#059669' : '#6EE7B7') + '; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ', act('penBackYes'));",
  "  }",
  "  if (S.modal === 'sold') {",
  "    fx.sdSub = S.sow.id + '’s litter · 10 weaned on ' + short(fw.weaned || S.today);",
  "    fx.sdDate = fmt(S.today);",
  "    fx.sdCount = S.soldCount || 'Click to fill in';",
  "    put('soldCount', 'width: 100%; padding: 12px 16px; border-radius: 12px; font: 500 14px ' + F + '; text-align: left; cursor: pointer; border: 1px solid #D4D4D4; background: #FFFFFF; color: ' + (S.soldCount ? '#171717' : '#A3A3A3') + '; ', act('soldCount'));",
  "    put('soldYes', 'flex: 1; padding: 10px 16px; border: none; border-radius: 12px; background: ' + (S.soldCount ? '#059669' : '#6EE7B7') + '; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer; ', act('soldYes'));",
  "  }",
].join(NL)
one('  fx.showAfter = showAfter;' + NL, '  fx.showAfter = showAfter;' + NL + vm + NL)
one('fx: fwx.fx, mFarrowRes:', "fx: fwx.fx, mPenBack: S.modal === 'penBack', mSold: S.modal === 'sold', mFarrowRes:")
one('  mReg: false, mBreed: false, mHeat: false,', '  mPenBack: false, mSold: false, mReg: false, mBreed: false, mHeat: false,')
one('const PATHS = ["nav0",', 'const PATHS = ["fx.pbOpts","nav0",')
one('const LISTS = ["fx.dashTiles",', 'const LISTS = ["fx.pbOpts","fx.dashTiles",')

const shell = (body) => '<div class="fade" style="position: absolute; inset: 0; background: rgba(0,0,0,0.5); z-index: 40; display: flex; align-items: center; justify-content: center; padding: 16px"><div class="pop-a" style="width: 460px; display: flex; flex-direction: column; background: #FFFFFF; border-radius: 16px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); overflow: hidden">' + body + '</div></div>'
const head = (t, sub) => '<div style="padding: 16px 24px; border-bottom: 1px solid #E5E5E5"><h2 style="margin: 0; font-size: 20px; font-weight: 600">' + t + '</h2><p style="margin: 2px 0 0; font-size: 14px; color: #737373">' + sub + '</p></div>'
const foot = (k) => '<div style="padding: 16px 24px; border-top: 1px solid #E5E5E5; display: flex; gap: 8px"><button type="button" class="btn" onClick="{{A.' + k + '}}" style="{{L.' + k + '}}">Save</button></div>'
const penWin = '<sc-if value="{{mPenBack}}" hint-placeholder-val="{{false}}">' + NL +
  shell(head('Which pen does she go back to?', '{{fx.pbSub}}') +
    '<div style="padding: 20px 24px; display: flex; flex-direction: column; gap: 8px"><sc-for list="{{fx.pbOpts}}" as="o" hint-placeholder-count="3"><button type="button" class="btn" onClick="{{o.onClick}}" style="{{o.style}}"><span style="{{o.radio}}"><span style="{{o.dot}}"></span></span><span style="flex: 1; text-align: left">{{o.label}}</span><span style="font-size: 12px; color: #737373">{{o.note}}</span></button></sc-for></div>' +
    foot('penBackYes')) + NL + '</sc-if>' + NL
const soldWin = '<sc-if value="{{mSold}}" hint-placeholder-val="{{false}}">' + NL +
  shell(head('Piglets sold', '{{fx.sdSub}}') +
    '<div style="padding: 20px 24px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px">' +
    '<div><p style="margin: 0 0 6px; font-size: 14px; font-weight: 500; color: #404040">How many sold?<span style="margin-left: 2px; color: #EF4444">*</span></p><button type="button" class="btn" onClick="{{A.soldCount}}" style="{{L.soldCount}}">{{fx.sdCount}}</button></div>' +
    '<div><p style="margin: 0 0 6px; font-size: 14px; font-weight: 500; color: #404040">Sold on</p><div style="padding: 12px 16px; border: 1px solid #D4D4D4; border-radius: 12px; font-size: 14px">{{fx.sdDate}}</div></div>' +
    '<p style="grid-column: 1 / -1; margin: 0; font-size: 12px; color: #737373">When all are sold, their care plans close.</p></div>' +
    foot('soldYes')) + NL + '</sc-if>' + NL
one('<sc-if value="{{mHeat}}" hint-placeholder-val="{{false}}">', penWin + soldWin + '<sc-if value="{{mHeat}}" hint-placeholder-val="{{false}}">')


// A scan that says pregnant counts like two clear heat checks: she can be confirmed.
one("  const hasSecond = noHeat.some((c) => c.day >= 38);", "  const hasSecond = noHeat.some((c) => c.day >= 38);" + NL + "  const scanYes = checks.some((c) => c.method === 'scan' && c.result === 'no-heat');")
one("  else if (hasSecond) phase = 'no-return';", "  else if (hasSecond || scanYes) phase = 'no-return';")
one("  else if (hasSecond) meaning", "  else if (scanYes) meaning = { tone: 'good', icon: 'check', text: 'The scan shows she is pregnant. You can confirm it now.' };" + NL + "  else if (hasSecond) meaning")
one("text: kind === 'done' ? '✓ No heat · Day '", "text: kind === 'done' ? (lastIn.method === 'scan' ? '✓ Scan: pregnant · Day ' : '✓ No heat · Day ')")

const js = s.split('data-dc-script data-props=')[1].split('>').slice(1).join('>').split('</script>')[0]
new Function('DCLogic', js + NL + 'return Component')
fs.writeFileSync(dir + 'Main.dc.html', s)
console.log('round 3 ok')
