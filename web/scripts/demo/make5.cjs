// Round 5: "You've seen the tour!" card — even buttons (user, 2026-11-30).
const fs = require('fs')
const dir = __dirname + '/project/'
let s = fs.readFileSync(dir + 'Main.dc.html', 'utf8')
const F = 'Inter, system-ui, sans-serif'
const start = s.indexOf('<sc-if value="{{isDone}}" hint-placeholder-val="{{false}}">')
const end = s.indexOf('</sc-if>', s.indexOf('Back to Settings</button></p></sc-if>', start) + 40) + '</sc-if>'.length
if (start < 0 || end < start) throw new Error('done card')
const half = 'flex: 1; min-width: 0; height: 44px; display: flex; align-items: center; justify-content: center; padding: 0 12px; border-radius: 12px; font: 600 14px ' + F + '; white-space: nowrap; cursor: pointer; '
const plain = half + 'border: 1px solid #D4D4D4; background: #FFFFFF; color: #262626'
const green = half + 'border: 1px solid #A7F3D0; background: #ECFDF5; color: #047857'
const card =
  '<sc-if value="{{isDone}}" hint-placeholder-val="{{false}}">\n' +
  '<div style="margin-top: 20px; display: flex; flex-direction: column; gap: 10px">\n' +
  '<button type="button" class="btn" onClick="{{startPractice}}" style="height: 46px; padding: 0 16px; border: none; border-radius: 12px; background: #059669; color: #FFFFFF; font: 600 14px ' + F + '; cursor: pointer">Try a practice cycle</button>\n' +
  '<div style="display: flex; gap: 10px">' +
  '<button type="button" class="btn" onClick="{{lookAround}}" style="' + plain + '">I’ll look around first</button>' +
  '<sc-if value="{{guest}}" hint-placeholder-val="{{true}}"><button type="button" class="btn" onClick="{{createAcct}}" style="' + green + '">Create an account</button></sc-if>' +
  '<sc-if value="{{owner}}" hint-placeholder-val="{{false}}"><button type="button" class="btn" onClick="{{exitDemo}}" style="' + green + '">Back to Settings</button></sc-if>' +
  '</div>\n</div>\n</sc-if>'
s = s.slice(0, start) + card + s.slice(end)
fs.writeFileSync(dir + 'Main.dc.html', s)
console.log('round 5 ok')
