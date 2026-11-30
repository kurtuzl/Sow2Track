// Drives the board's logic without a browser: follows the helper card.
const fs = require('fs')
const s = fs.readFileSync(__dirname + '/project/Main.dc.html', 'utf8')
const js = s.split('data-dc-script data-props=')[1].split('>').slice(1).join('>').split('</script>')[0]
class DCLogic { constructor(p) { this.props = p || {}; } setState(x) { this.state = { ...this.state, ...(typeof x === 'function' ? x(this.state) : x) } } }
global.setTimeout = () => 0
const Component = new Function('DCLogic', js + '\nreturn Component')(DCLogic)
const c = new Component({})
const v = () => c.renderVals()
const log = (...a) => console.log(...a)
log('start login:', v().loginOn)
v().tryDemo(); log('tour step0 centered:', v().centered, v().center.title)
v().finish(); log('done card:', v().center.title)
v().startPractice()
function drive(stopIf, max = 400) {
  for (let i = 0; i < max; i++) {
    const x = v()
    if (stopIf(x)) return i
    const lits = x.coach && x.coach.lits
    if (lits && lits.length) { c.nextStep(); continue }
    if (x.coach && x.coach.onBtn) { x.coach.onBtn(); continue }
    throw new Error('stuck: ' + (x.coach && x.coach.title))
  }
  throw new Error('too long')
}
drive((x) => x.showReceipt)
let x = v()
log('receipt: next-buttons', x.rc.careBtn.includes('width: 142px'), '| sits:', x.rc.sits.map((t) => t.title).join(', '))
for (const key of ['scan', 'sold']) {
  const sit = x.rc.sits.find((t) => t.title === (key === 'scan' ? 'Ultrasound scan' : 'Piglets sold'))
  sit.onClick()
  const titles = []
  try { drive((y) => { if (y.coach && titles[titles.length - 1] !== y.coach.title) titles.push(y.coach.title + ' [' + (y.coach.lits||[]).join(',') + '] m=' + c.state.sim.modal + ' meth=' + (c.state.sim.heat&&c.state.sim.heat.method)); return y.showReceipt }, 30) } catch (e) { log(titles.join(' > ')); throw e }
  x = v()
  log(key, '→', titles.join(' > '))
  log('   ', x.rc.sitCount, x.rc.sits.find((t) => t.title === sit.title).done ? 'DONE' : 'not done')
}
