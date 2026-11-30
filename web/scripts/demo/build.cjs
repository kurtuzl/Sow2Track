// Rebuilds the step-by-step demo: the old onboarding mockup (project/Main.orig.html)
// → each round of changes (make*.cjs) → project/Main.dc.html (the canvas board)
// → web/src/demo/demoMarkup.html + demoLogic.js. Then follows the helper card
// through the practice and two situations as a quick check.
//   node web/scripts/demo/build.cjs
const { execFileSync } = require('child_process')
const path = require('path')
const run = (file, ...args) => execFileSync(process.execPath, [path.join(__dirname, file), ...args], { stdio: 'inherit' })
for (const file of ['make.cjs', 'make2.cjs', 'make3.cjs', 'make4.cjs', 'make5.cjs', 'make6.cjs', 'make7.cjs', 'make8.cjs']) run(file)
run('gen-app.cjs')
run('sim.cjs')
