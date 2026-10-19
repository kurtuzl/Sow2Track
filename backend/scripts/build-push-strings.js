// Copies the notification wording the phone app shows (English + Filipino)
// from mobile/lib/i18n/translations.dart into src/utils/pushStrings.json, so
// push pop-ups say exactly what the 🔔 list says. Run it again after changing
// any notification wording on the phone:
//
//   node scripts/build-push-strings.js
//
// Only the keys pop-ups use are copied (notification titles and bodies, task
// kinds, a few day / reason words).
const fs = require("fs");
const path = require("path");

const SOURCE = path.resolve(__dirname, "../../mobile/lib/i18n/translations.dart");
const TARGET = path.resolve(__dirname, "../src/utils/pushStrings.json");

const WANTED = [
  /^notif/,
  /Label$/,
  /^kind/,
  /^(vaccine|medication|practice)Category$/,
  /^archiveReason/,
  /^(oneDay|nDays)(Earlier|Later)$/,
];

const unescape = (s) =>
  s.replace(/\\(["'$\\n])/g, (_, c) => (c === "n" ? "\n" : c));

const text = fs.readFileSync(SOURCE, "utf8");
// The two language maps: "en": { … } and "tl": { … }.
const starts = [...text.matchAll(/^ {2}"(\w+)": \{$/gm)].map((m) => ({ lang: m[1], at: m.index }));
if (starts.length < 2) throw new Error("Could not find the language maps in translations.dart");

const out = {};
starts.forEach(({ lang, at }, i) => {
  const block = text.slice(at, starts[i + 1]?.at ?? text.length);
  const strings = {};
  for (const m of block.matchAll(/^ {4}"(\w+)":\s*"((?:[^"\\]|\\.)*)"/gm)) {
    if (WANTED.some((re) => re.test(m[1]))) strings[m[1]] = unescape(m[2]);
  }
  out[lang] = Object.fromEntries(Object.entries(strings).sort(([a], [b]) => a.localeCompare(b)));
});

fs.writeFileSync(TARGET, JSON.stringify(out, null, 2) + "\n");
console.log(
  `Wrote ${path.relative(process.cwd(), TARGET)}: ` +
    Object.entries(out).map(([lang, s]) => `${lang} ${Object.keys(s).length}`).join(", ")
);
