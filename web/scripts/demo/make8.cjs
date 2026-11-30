// Round 8 (user, 2026-11-30): the summary's "Previous step" was confusing →
// "Practice again" (starts the practice cycle over).
const fs = require('fs')
const dir = __dirname + '/project/'
let s = fs.readFileSync(dir + 'Main.dc.html', 'utf8')
const m = s.match(/<button type="button" class="btn" onClick="\{\{h\.back\}\}" style="(align-self: center;[^"]*)">.{0,400}?Previous step<\/button>/)
if (!m || s.split(m[0]).length !== 2) throw new Error('summary previous step')
const icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path d="M3 3v5h5"></path></svg>'
s = s.replace(m[0], '<button type="button" class="btn" onClick="{{startPractice}}" style="' + m[1] + '">' + icon + 'Practice again</button>')
fs.writeFileSync(dir + 'Main.dc.html', s)
console.log('round 8 ok')
