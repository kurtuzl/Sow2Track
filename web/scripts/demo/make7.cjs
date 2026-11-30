// Round 7 (user, 2026-11-30): no "I'll look around first"; "Stop practice"
// becomes "Skip" → the summary, where every part can still be tried.
const fs = require('fs')
const dir = __dirname + '/project/'
let s = fs.readFileSync(dir + 'Main.dc.html', 'utf8')
const one = (a, b) => {
  const n = s.split(a).length - 1
  if (n !== 1) throw new Error(n + 'x: ' + a.slice(0, 90))
  s = s.replace(a, () => b)
}

// Tour's last card: Try a practice cycle, then one full-width button.
const look = s.match(/<button type="button" class="btn" onClick="\{\{lookAround\}\}" style="[^"]*">I’ll look around first<\/button>/)[0]
one(look, '')
one('<div style="display: flex; gap: 10px"><sc-if value="{{guest}}"', '<div style="display: flex"><sc-if value="{{guest}}"')

// Skip → summary.
one("    case 'receipt': case 'back': {",
  "    case 'skipAll': {\n" +
  "      // A part or situation: back to the summary as it was.\n" +
  "      if (s.side || s.scenario) return simAct(s, 'receipt');\n" +
  "      // The first cycle not finished yet: set her up pregnant, then the summary.\n" +
  "      const ready = s.br && s.br.status === 'gestation' ? s : { ...pregnantOf(s), covered: s.covered || {} };\n" +
  "      return simAct({ ...ready, modal: null }, 'receipt');\n" +
  "    }\n" +
  "    case 'receipt': case 'back': {")
one("      stop: () => set({ mode: 'home', sim: null }),", "      stop: act('skipAll'),")
one('>Stop practice<', '>Skip<')

fs.writeFileSync(dir + 'Main.dc.html', s)
console.log('round 7 ok')
