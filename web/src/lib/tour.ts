// The guided tour (Owner, Web): after the welcome screen (FarmReadyPage), one slide per menu
// page — a real photo of the page (public/tour/*.png, 1280×800, sample farm)
// with the button to press lit. Words in English and Tagalog. <b>…</b> marks
// the app's own button and page names.
import type { Language } from './i18n/translations'

/** One slide: its photo and where the lit button sits on it (x, y, w, h at 1280×800). */
export interface TourShot {
  photo: string
  spot: [number, number, number, number]
}

export const TOUR_SHOTS: TourShot[] = [
  { photo: '/tour/dashboard.png', spot: [431, 285, 155, 124] },
  { photo: '/tour/sows.png', spot: [1114, 99, 142, 36] },
  { photo: '/tour/breeding.png', spot: [1082, 89, 166, 36] },
  { photo: '/tour/calendar.png', spot: [703, 197, 102, 30] },
  { photo: '/tour/tasks.png', spot: [1135, 99, 121, 36] },
  { photo: '/tour/health.png', spot: [289, 365, 185, 40] },
  { photo: '/tour/care.png', spot: [1005, 365, 226, 30] },
  { photo: '/tour/caretaker.png', spot: [1095, 99, 161, 36] },
  { photo: '/tour/analytics.png', spot: [1164, 105, 88, 36] },
  { photo: '/tour/language.png', spot: [773, 206, 474, 77] },
  { photo: '/tour/notifications.png', spot: [773, 283, 474, 76] },
]
export const TOUR_PHOTO_W = 1280
export const TOUR_PHOTO_H = 800

export interface TourWords {
  step: string
  skip: string
  back: string
  next: string
  start: string
  doneTitle: string
  doneSub: string
  again: string
  close: string
  slides: [string, string][]
}

export const TOUR_WORDS: Record<Language, TourWords> = {
  en: {
    step: 'Step {n} of {m}',
    skip: 'Skip',
    back: 'Back',
    next: 'Next',
    start: 'Start using Sow2Track',
    doneTitle: 'You’re all set!',
    doneSub: 'See this again anytime: Settings → Take the tour.',
    again: 'See it again',
    close: 'Close',
    slides: [
      ['Start at your Dashboard', 'Your farm at a glance. <b>Due today</b> shows everything that needs you today, across all areas.'],
      ['Register your sows and boars', 'Open <b>Sows & Boars</b> and press <b>Register Sow</b>. Many at once? <b>Register Multiple</b> keeps the breed and pen for you.'],
      ['Record each breeding', 'In <b>Breeding & Farrowing</b>, press <b>Record Breeding</b>. The app reminds you to check her for heat on Day 18–24 and 38–45. Press <b>Farrowed</b> when she gives birth, then record weaning when her piglets are weaned.'],
      ['See it all by date', '<b>Calendar</b> puts farrowings, checks, care and tasks on their day. <b>Due today</b> lists what’s for today.'],
      ['Give out the work', 'In <b>Tasks</b>, press <b>New Task</b> and pick who does it. You see when it’s done.'],
      ['Check her health', 'In <b>Health Assessment</b>, press <b>Start Assessment</b>. Red or amber means she needs you.'],
      ['Plan vaccines and care', 'In <b>Vaccination & Care</b>, pick a sow and press <b>Recommended</b> to see the vaccines and medicine the app suggests, then <b>Apply all</b> to plan them. Mark each one done when it’s given.'],
      ['Invite your team', 'In <b>Caretaker</b>, press <b>Invite Caretaker</b>. You see each one’s work: due today, overdue, done.'],
      ['See how your sows do', '<b>Sow Analytics</b> shows farrowings, piglets born alive and more. Pick <b>This year</b> or another period.'],
      ['Change the language', 'In <b>Settings → Language Settings</b>, pick <b>English</b> or <b>Tagalog</b>. The whole app changes right away.'],
      ['Never miss a reminder', 'In <b>Settings → Notification Settings</b>, pick your reminders and turn on pop-ups on this computer. <b>Take the tour</b> shows this guide again.'],
    ],
  },
  tl: {
    step: 'Hakbang {n} ng {m}',
    skip: 'Laktawan',
    back: 'Bumalik',
    next: 'Susunod',
    start: 'Simulan ang Sow2Track',
    doneTitle: 'Handa ka na!',
    doneSub: 'Makikita mo ulit ito: Settings → Pasyal sa app.',
    again: 'Tingnan ulit',
    close: 'Isara',
    slides: [
      ['Magsimula sa Dashboard', 'Buong farm sa isang tingin. Nasa <b>Due today</b> ang lahat ng kailangan mo ngayon.'],
      ['Iparehistro ang mga inahin at barako', 'Buksan ang <b>Sows & Boars</b> at pindutin ang <b>Register Sow</b>. Marami nang sabay? Naiiwan ng <b>Register Multiple</b> ang lahi at kulungan.'],
      ['Itala ang bawat pagpapalahi', 'Sa <b>Breeding & Farrowing</b>, pindutin ang <b>Record Breeding</b>. Ipapaalala ng app ang heat check sa Day 18–24 at 38–45. Pindutin ang <b>Farrowed</b> kapag nanganak na siya, saka itala ang pag-awat ng mga biik.'],
      ['Makita lahat ayon sa petsa', 'Nasa <b>Calendar</b> ang panganganak, check, alaga at gawain sa kani-kanilang araw. Nasa <b>Due today</b> ang para ngayon.'],
      ['Magbigay ng gawain', 'Sa <b>Tasks</b>, pindutin ang <b>New Task</b> at piliin kung sino ang gagawa. Makikita mo kapag tapos na.'],
      ['Suriin ang kalusugan', 'Sa <b>Health Assessment</b>, pindutin ang <b>Start Assessment</b>. Pula o dilaw: kailangan ka niya.'],
      ['Planuhin ang bakuna at alaga', 'Sa <b>Vaccination & Care</b>, pumili ng inahin at pindutin ang <b>Recommended</b> para makita ang mungkahing bakuna at gamot, saka <b>Apply all</b> para maplano. Markahang tapos kapag naibigay na.'],
      ['Imbitahin ang team mo', 'Sa <b>Caretaker</b>, pindutin ang <b>Invite Caretaker</b>. Makikita mo ang gawain ng bawat isa: ngayon, lampas na, tapos.'],
      ['Tingnan ang lagay ng mga inahin', 'Ipinapakita ng <b>Sow Analytics</b> ang panganganak, biik na buhay at iba pa. Piliin ang <b>This year</b> o ibang panahon.'],
      ['Palitan ang wika', 'Sa <b>Settings → Language Settings</b>, piliin ang <b>English</b> o <b>Tagalog</b>. Magbabago agad ang buong app.'],
      ['Huwag palampasin ang paalala', 'Sa <b>Settings → Notification Settings</b>, piliin ang paalala at i-on ang pop-up sa computer na ito. Sa <b>Pasyal sa app</b> makikita ulit ang gabay na ito.'],
    ],
  },
}

/** "Step {n} of {m}" → "Step 2 of 11". */
export function fillTour(text: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), text)
}

/** Splits a line at its <b>…</b> parts: [text, bold?][]. */
export function boldParts(text: string): [string, boolean][] {
  return text.split(/(<b>.*?<\/b>)/g).filter(Boolean).map((p) =>
    p.startsWith('<b>') ? [p.slice(3, -4), true] : [p, false],
  )
}
