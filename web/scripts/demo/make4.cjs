// Round 4: hooks for the real app — where it starts, Exit / Create account,
// and the wording when an Owner opens it from Settings (not a guest).
const fs = require('fs')
const dir = __dirname + '/project/'
let s = fs.readFileSync(dir + 'Main.dc.html', 'utf8')
const one = (a, b) => {
  const n = s.split(a).length - 1
  if (n !== 1) throw new Error(n + 'x: ' + a.slice(0, 90))
  s = s.replace(a, () => b)
}
const NL = '\n'

// Start where the app says (the mockup still starts on its login page).
one("this.state = { step: 0, mode: 'login', sim: null };", "this.state = { step: 0, mode: (props && props.startMode) || 'login', sim: null };")

// Exit / Create account go to the app when it gives them.
one("      exitDemo: () => set({ mode: 'login', step: 0, sim: null, hist: [] }),",
  "      exitDemo: () => (this.props.onExit ? this.props.onExit() : set({ mode: 'login', step: 0, sim: null, hist: [] })),\n" +
  "      createAcct: () => (this.props.onCreate ? this.props.onCreate() : set({ mode: 'login', step: 0, sim: null, hist: [] })),\n" +
  "      guest: this.props.guest !== false, owner: this.props.guest === false,\n" +
  "      lbl: this.props.guest === false\n" +
  "        ? { chip: 'Practice farm · nothing is saved', exit: 'Exit tour', endTag: 'Practice', endLine: 'Nothing was saved', endMain: 'Go to my Dashboard', endOther: 'Back to Settings' }\n" +
  "        : { chip: 'Demo farm · nothing is saved', exit: 'Exit demo', endTag: 'Demo', endLine: 'Nothing was saved · ready for your own farm?', endMain: 'Create my farm', endOther: 'Back to sign in' },")
// The welcome card for an Owner who is already signed in.
one("      center: { title: s.title || '', body: s.body || '' },",
  "      center: this.props.guest === false && step === 0\n" +
  "        ? { title: 'Welcome to the Sow2Track tour!', body: 'This is Dela Cruz Piggery, a practice farm. This short tour shows you where things are. Nothing you do here is saved.' }\n" +
  "        : { title: s.title || '', body: s.body || '' },")

// Top bar
let top = s.match(/<div style="display: flex; align-items: center; gap: 10px"><span style="display: flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px[^\n]*?<span style="width: 1px; height: 22px; background: #E5E5E5"><\/span>/)[0]
let top2 = top.replace('Demo farm · nothing is saved', '{{lbl.chip}}')
  .replace(/(<button type="button" class="btn" onClick="\{\{exitDemo\}\}" style="height: 32px; padding: 0 12px; border: none; border-radius: 10px; background: #059669[^>]*>Create an account<\/button>)/,
    (m) => '<sc-if value="{{guest}}" hint-placeholder-val="{{true}}">' + m.replace('{{exitDemo}}', '{{createAcct}}') + '</sc-if>')
  .replace('Exit demo</button>', '{{lbl.exit}}</button>')
if (top2 === top || !top2.includes('{{createAcct}}') || !top2.includes('{{lbl.exit}}')) throw new Error('top bar')
one(top, top2)

// Last tour card's line
const ready = s.match(/<p style="margin: 6px 0 0; font-size: 12px; color: #737373">Ready for your own farm\? [^\n]*?<\/p>/)[0]
one(ready, '<sc-if value="{{guest}}" hint-placeholder-val="{{true}}">' + ready.replace('{{exitDemo}}', '{{createAcct}}') + '</sc-if>' +
  '<sc-if value="{{owner}}" hint-placeholder-val="{{false}}"><p style="margin: 6px 0 0; font-size: 12px; color: #737373"><button type="button" class="btn" onClick="{{exitDemo}}" style="padding: 0; border: none; background: transparent; color: #047857; font: 600 12px Inter, system-ui, sans-serif; cursor: pointer">Back to Settings</button></p></sc-if>')

// End screen
one('<span style="padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.18); color: #FFFFFF; font-size: 11px; font-weight: 600">Demo</span>Nothing was saved · ready for your own farm?</p>',
  '<span style="padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.18); color: #FFFFFF; font-size: 11px; font-weight: 600">{{lbl.endTag}}</span>{{lbl.endLine}}</p>')
one('<button type="button" class="btn" onClick="{{exitDemo}}" style="{{rc.realStyle}}">Create my farm</button>',
  '<button type="button" class="btn" onClick="{{createAcct}}" style="{{rc.realStyle}}">{{lbl.endMain}}</button>')
one('white-space: nowrap; cursor: pointer">Back to sign in</button>', 'white-space: nowrap; cursor: pointer">{{lbl.endOther}}</button>')

// The glowing button is marked with data-lit by the app's viewer (style text differs there).
one("const el = document.querySelector('[style*=\"animation: glow\"]')", "const el = document.querySelector('[data-lit]') || document.querySelector('[style*=\"animation: glow\"]')")

const js = s.split('data-dc-script data-props=')[1].split('>').slice(1).join('>').split('</script>')[0]
new Function('DCLogic', js + NL + 'return Component')
fs.writeFileSync(dir + 'Main.dc.html', s)
console.log('round 4 ok')
