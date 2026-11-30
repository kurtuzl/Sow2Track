// Round 6: even buttons everywhere in the tour cards (user, 2026-11-30).
const fs = require('fs')
const dir = __dirname + '/project/'
let s = fs.readFileSync(dir + 'Main.dc.html', 'utf8')
const one = (a, b) => {
  const n = s.split(a).length - 1
  if (n !== 1) throw new Error(n + 'x: ' + a.slice(0, 90))
  s = s.replace(a, () => b)
}
const F = 'Inter, system-ui, sans-serif'

// 1. Welcome card: Start the tour (green) over an outlined Skip for now, both full width.
one('<button type="button" class="btn" onClick="{{next}}" style="padding: 12px 16px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px Inter, system-ui, sans-serif">Start the tour</button>\n<button type="button" class="btn" onClick="{{finish}}" style="padding: 12px 16px; border: none; border-radius: 12px; background: transparent; color: #525252; font: 600 14px Inter, system-ui, sans-serif">Skip for now</button>',
  '<button type="button" class="btn" onClick="{{next}}" style="height: 46px; padding: 0 16px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer">Start the tour</button>\n<button type="button" class="btn" onClick="{{finish}}" style="height: 44px; padding: 0 16px; border: 1px solid #D4D4D4; border-radius: 12px; background: #FFFFFF; color: #262626; font: 600 14px ' + F + '; cursor: pointer">Skip for now</button>')
one('<div style="margin-top: 20px; display: flex; flex-direction: column; gap: 8px">\n<button type="button" class="btn" onClick="{{next}}"',
  '<div style="margin-top: 20px; display: flex; flex-direction: column; gap: 10px">\n<button type="button" class="btn" onClick="{{next}}"')

// 2. Tour step card: Back and Next / Finish the same width.
one('onClick="{{back}}" style="padding: 8px 16px; border: 2px solid #059669;', 'onClick="{{back}}" style="min-width: 96px; padding: 8px 16px; border: 2px solid #059669;')
one('onClick="{{next}}" style="padding: 8px 16px; border: 2px solid #059669;', 'onClick="{{next}}" style="min-width: 96px; padding: 8px 16px; border: 2px solid #059669;')

// 3. Guide card: Stop practice boxed like Parts.
one('<button type="button" class="btn" onClick="{{h.stop}}" style="padding: 4px 0; border: none; background: transparent; color: #737373;',
  '<button type="button" class="btn" onClick="{{h.stop}}" style="padding: 4px 8px; border: 1px solid #E5E5E5; border-radius: 8px; background: #FFFFFF; color: #404040;')

// 4. Guide card: Previous step and Next step the same width.
one('onClick="{{h.back}}" style="display: flex; align-items: center; gap: 4px; padding: 8px 12px 8px 8px;',
  'onClick="{{h.back}}" style="min-width: 132px; justify-content: center; display: flex; align-items: center; gap: 4px; padding: 8px 12px 8px 8px;')
one('onClick="{{h.next}}" style="display: flex; align-items: center; gap: 4px; padding: 8px 8px 8px 12px;',
  'onClick="{{h.next}}" style="min-width: 132px; justify-content: center; display: flex; align-items: center; gap: 4px; padding: 8px 8px 8px 12px;')

fs.writeFileSync(dir + 'Main.dc.html', s)
console.log('round 6 ok')
