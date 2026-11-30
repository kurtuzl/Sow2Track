// Writes the demo into the Web app: the mockup's markup (as is) and its logic.
const fs = require('fs')
const src = fs.readFileSync(__dirname + '/project/Main.dc.html', 'utf8')
const out = process.argv[2] || require('path').join(__dirname, '../../src/demo')
const assets = (t) => t
  .split('/_blob/a0373167f1e0a1306e1c6eeec52414ed').join('/Logo.png')
  .split('/_blob/8e4f37bc46b6c6254908b0a17eb9a09a').join('/pig_nobg.png')
  .split('/_blob/fd0d579f37bee90cea311922d3477ba9').join('/pigBG.jpg')
const markup = assets(src.slice(src.indexOf('<x-dc>') + 6, src.indexOf('</x-dc>')))
if (markup.includes('/_blob/')) throw new Error('blob left in markup')
const js = assets(src.split('data-dc-script data-props=')[1].split('>').slice(1).join('>').split('</script>')[0])
if (js.includes('/_blob/')) throw new Error('blob left in logic')
// Module code is strict: make sure the logic runs that way.
new Function('DCLogic', '"use strict";\n' + js + '\nreturn Component')
const head = '// Generated from the "Web login demo, step by step" mockup (Main.dc.html).\n' +
  '// Do not edit by hand: change the mockup and generate again.\n'
fs.writeFileSync(out + '/demoMarkup.html', '<!-- ' + head.replace(/\/\/ /g, '').trim() + ' -->\n' + markup.trim() + '\n')
fs.writeFileSync(out + '/demoLogic.js', head + '/* eslint-disable */\n// @ts-nocheck\nexport function createDemoComponent(DCLogic) {\n' + js + '\nreturn Component\n}\n')
console.log('markup', markup.length, 'logic', js.length)
