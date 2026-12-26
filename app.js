'use strict';
/* כל הנתונים נשמרים במכשיר בלבד (localStorage). אין שרת. */
const KEY = 'success-plan-v1';
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const task = (text = '', from = null) => ({ id: uid(), text, done: null, say: '', intend: '', from });
const YES = 'אני מדהים - ביצעתי', NO = 'אני מכיר בזה שלא ביצעתי';
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const nice = s => s ? fromIso(s).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' }) : '';

/* סוף השבוע = יום הסיכום הקרוב, לפחות 3 ימים קדימה, כדי שסיכום מוקדם או מאוחר לא ייצור שבוע של יום אחד */
function nextEnd(startIso, day) {
  const d = fromIso(startIso);
  d.setDate(d.getDate() + 3);
  while (d.getDay() !== day) d.setDate(d.getDate() + 1);
  return iso(d);
}
function newWeek(day, tasks = [task()]) {
  const start = iso(new Date());
  return { start, end: nextEnd(start, day), tasks, wins: '', dilemmas: '', learned: '' };
}
function fresh() {
  return { ready: false, name: '', goal: '', value: '', phone: '', email: '', day: 0, time: '20:00', week: newWeek(0), next: null, archive: [] };
}
/* התאמת נתונים שנשמרו בגרסה קודמת: "תיקון" הפך ל"אומר אחרת", והדילמות הופרדו */
function upgrade(s) {
  for (const w of [s.week, ...s.archive]) {
    w.dilemmas = w.dilemmas || '';
    for (const t of w.tasks) { t.say = t.say || t.fix || ''; t.intend = t.intend || ''; delete t.fix; }
  }
  return s;
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.week) return upgrade({ ...fresh(), ...s }); } catch (e) { /* נתונים פגומים */ }
  return fresh();
}
let S = load();
let view = S.ready ? 'home' : 'setup';
let current = null;   // הדוח שמוצג
let undo = null;      // מצב לפני סגירת השבוע, לחזרה לעריכה
let notice = '';

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { alert('השמירה נכשלה. כדאי להוריד גיבוי בהגדרות.'); }
}
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(k => k != null && k !== false));
  return el;
}
const grow = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; };
function area(obj, key, props = {}) {
  return h('textarea', { rows: 1, value: obj[key], ...props, oninput: e => { obj[key] = e.target.value; grow(e.target); save(); } });
}
function field(label, obj, key, props = {}) {
  return h('label', { class: 'field' }, h('span', {}, label),
    h('input', { value: obj[key], ...props, oninput: e => { obj[key] = e.target.value; save(); } }));
}
const btn = (label, onclick, cls = '', props = {}) => h('button', { type: 'button', class: cls, onclick, ...props }, label);
function go(v) { view = v; notice = ''; render(); scrollTo(0, 0); }
const filled = list => list.filter(t => t.text.trim());

function isDue() {
  const [hh, mm] = S.time.split(':').map(Number);
  const d = fromIso(S.week.end); d.setHours(hh, mm);
  return filled(S.week.tasks).length > 0 && new Date() >= d;
}

/* ---------- רשימת משימות ניתנת לעריכה ---------- */
function planList(tasks, marks) {
  const states = [[null, '', 'לא סומן'], [true, '✓', YES], [false, '✕', NO]];
  const ul = h('ul', { class: 'list' }, tasks.map(t => {
    const i = states.findIndex(s => s[0] === t.done);
    return h('li', { class: 'row' },
      marks && h('button', {
        type: 'button', class: 'mark ' + (t.done === true ? 'yes' : t.done === false ? 'no' : ''),
        'aria-label': `${t.text || 'משימה'}: ${states[i][2]}. לחיצה לשינוי`,
        onclick: () => { t.done = states[(i + 1) % 3][0]; save(); render(); }
      }, h('span', {}, states[i][1])),
      area(t, 'text', { placeholder: 'מה אעשה השבוע?', 'aria-label': 'משימה', 'data-task': t.id }),
      h('button', {
        type: 'button', class: 'x', 'aria-label': 'מחיקת המשימה ' + t.text,
        onclick: () => {
          if (t.text.trim() && !confirm('למחוק את המשימה?')) return;
          tasks.splice(tasks.indexOf(t), 1); save(); render();
        }
      }, '×'));
  }));
  return h('div', {}, tasks.length ? ul : null, btn('+ הוספת משימה', () => {
    const t = task(); tasks.push(t); save(); render();
    $(`[data-task="${t.id}"]`).focus();
  }));
}

const longField = (label, hint, obj, key) => h('label', { class: 'field' },
  h('span', {}, label), hint && h('small', { class: 'muted' }, hint), area(obj, key));
const reflections = w => [
  longField('הוקרות והצלחות', '', w, 'wins'),
  longField('דילמות', 'מה אני עושה שלא מקדם אותי', w, 'dilemmas'),
  longField('מה למדתי על התהליך שלי', '', w, 'learned')];

/* ---------- מסכים ---------- */
const views = {
  setup() {
    return [h('h1', {}, 'ברוכים הבאים'),
      h('p', { class: 'muted' }, 'היעד והערך המוביל נכתבים למעלה, ויישארו שם תמיד. אפשר לשנות הכול בכל זמן.'),
      field('שם', S, 'name', { autocomplete: 'name' }), schedule(),
      btn('להתחיל', () => {
        S.ready = true; S.week.end = nextEnd(S.week.start, S.day); save();
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
        go('home');
      }, 'primary'),
      h('div', {}, restoreButton())];
  },

  home() {
    const w = S.week;
    return [isDue() && h('section', { class: 'due' }, h('p', {}, h('strong', {}, 'הגיע הזמן לסיכום השבועי')), btn('להתחיל את הסיכום', () => go('review'))),
      h('div', { class: 'head' }, h('h1', {}, 'התכנון השבועי'), btn('הגדרות', () => go('settings'), 'link')),
      h('p', { class: 'muted' }, `${nice(w.start)} עד ${nice(w.end)}`),
      planList(w.tasks, true),
      h('h2', {}, 'לרשום תוך כדי השבוע'),
      ...reflections(w),
      !isDue() && btn('לסכם את השבוע עכשיו', () => go('review'), 'primary'),
      S.archive.length > 0 && h('h2', {}, 'שבועות קודמים'),
      S.archive.length > 0 && h('ul', { class: 'list' }, S.archive.map(a => h('li', {},
        btn(`${nice(a.start)} עד ${nice(a.end)}`, () => { current = a; undo = null; go('report'); }, 'arch'))))];
  },

  review() {
    const w = S.week, tasks = filled(w.tasks);
    return [h('p', { class: 'muted' }, 'שלב 1 מתוך 2'), h('h1', {}, 'איך היה השבוע?'),
      h('ul', { class: 'list' }, tasks.map(t => h('li', {},
        h('strong', {}, t.text),
        h('div', { class: 'pair' },
          btn(YES, () => { t.done = true; save(); render(); }, 'yes', { 'aria-pressed': String(t.done === true) }),
          btn(NO, () => { t.done = false; save(); render(); }, 'no', { 'aria-pressed': String(t.done === false) })),
        longField('אומר אחרת', 'מה אתה אומר שאתה עושה אחרת', t, 'say'),
        longField('מתכוון אחרת', 'האם אתה מתכוון לעשות את זה?', t, 'intend')))),
      ...reflections(w),
      h('p', { class: 'err', role: 'alert' }, notice),
      btn('לתכנון השבוע הבא', () => {
        const left = tasks.filter(t => t.done === null).length;
        if (left) { notice = left === 1 ? 'נשארה משימה אחת לסמן: ביצעתי או לא ביצעתי.' : `נשארו ${left} משימות לסמן: ביצעתי או לא ביצעתי.`; return render(); }
        if (!S.next) S.next = [task()];
        save(); go('plan');
      }, 'primary'),
      btn('חזרה', () => go('home'), 'link')];
  },

  plan() {
    const missed = S.week.tasks.filter(t => t.text.trim() && t.done === false && !S.next.some(n => n.from === t.id));
    return [h('p', { class: 'muted' }, 'שלב 2 מתוך 2'), h('h1', {}, 'התכנון לשבוע הבא'),
      h('p', { class: 'muted' }, 'זה גם הזמן לבדוק אם היעד והערך שלמעלה עדיין מתאימים.'),
      planList(S.next, false),
      missed.length > 0 && h('h2', {}, 'מה שאני אומר מחדש'),
      missed.length > 0 && h('ul', { class: 'list' }, missed.map(t => {
        const input = h('textarea', { rows: 1, value: t.say.trim() || t.text, 'aria-label': 'אומר מחדש: ' + t.text, oninput: e => grow(e.target) });
        return h('li', {}, h('p', { class: 'muted' }, 'לא ביצעתי: ' + t.text), input,
          btn('+ הוספה לתכנון', () => {
            if (!input.value.trim()) return input.focus();
            S.next = [...filled(S.next), task(input.value.trim(), t.id)]; save(); render();
          }, 'add'));
      })),
      h('p', { class: 'err', role: 'alert' }, notice),
      btn('לסיים ולהכין את הדוח', finish, 'primary'),
      btn('חזרה', () => go('review'), 'link')];
  },

  report() {
    const canvas = drawReport(current);
    const box = h('img', { class: 'report', alt: reportText(current), src: canvas.toDataURL('image/png') });
    // שני הקבצים מוכנים מראש, כי השיתוף חייב לקרות מיד עם הלחיצה
    const base = `תוכנית הצלחה ${fromIso(current.end).toLocaleDateString('he-IL').replace(/\D+/g, '-')}`;
    const word = new File([reportDocx(current)], base + '.docx', { type: DOCX });
    let image = null;
    canvas.toBlob(b => { image = new File([b], base + '.png', { type: 'image/png' }); });
    const err = h('p', { class: 'err', role: 'alert' });
    const send = async file => {
      err.textContent = '';
      if (!file) { err.textContent = 'התמונה עוד מתכוננת. אפשר לנסות שוב.'; return; }
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; }
        catch (e) { if (e.name === 'AbortError') return; }
      }
      download(file, file.name);
      err.textContent = `הקובץ נשמר בהורדות: ${file.name}`;
    };
    const phone = S.phone.replace(/\D/g, '').replace(/^0/, '972');
    const text = encodeURIComponent(reportText(current));
    const subject = encodeURIComponent(`תוכנית הצלחה, ${nice(current.start)} עד ${nice(current.end)}`);
    return [h('h1', {}, undo ? 'הדוח מוכן' : 'דוח שבועי'), box,
      btn('שליחת הדוח למאמן (Word)', () => send(word), 'primary'),
      h('div', { class: 'stack' }, btn('שליחה כתמונה', () => send(image))),
      h('p', { class: 'muted' }, 'אם הטלפון תומך, ייפתח חלון שיתוף ובו בוחרים וואטסאפ או מייל. אם לא, הקובץ יישמר בהורדות ומצרפים אותו להודעה.'),
      err,
      h('h2', {}, 'או לשלוח כטקסט, ישירות למאמן'),
      h('div', { class: 'pair' },
        h('a', { class: 'btn', href: `https://wa.me/${phone}?text=${text}`, target: '_blank', rel: 'noopener' }, 'וואטסאפ'),
        h('a', { class: 'btn', href: `mailto:${encodeURIComponent(S.email.trim())}?subject=${subject}&body=${text}` }, 'מייל')),
      undo && btn('חזרה לעריכה', () => { S = undo; undo = null; save(); go('plan'); }, 'link'),
      h('div', {}, btn('למסך הבית', () => { undo = null; go('home'); }, 'link'))];
  },

  settings() {
    return [h('h1', {}, 'הגדרות'), h('p'),
      field('שם', S, 'name'),
      field('טלפון של המאמן', S, 'phone', { type: 'tel', dir: 'ltr' }),
      field('מייל של המאמן', S, 'email', { type: 'email', dir: 'ltr' }),
      h('h2', {}, 'הזמן הקבוע לסיכום'), schedule(),
      h('p', { class: 'muted' }, 'התזכורת עצמה מגיעה מיומן הטלפון. אחרי שינוי יום או שעה מוסיפים אותה מחדש ומוחקים את הקודמת.'),
      h('div', { class: 'stack' },
        btn('הוספה ליומן Google', () => open(calendar().google, '_blank', 'noopener')),
        btn('קובץ ליומן אחר', () => download(new Blob([calendar().ics], { type: 'text/calendar' }), 'weekly-summary.ics'))),
      h('h2', {}, 'תאריכי השבוע הנוכחי'),
      field('מתאריך', S.week, 'start', { type: 'date', required: true, onchange: fixDates }),
      field('עד תאריך', S.week, 'end', { type: 'date', required: true, onchange: fixDates }),
      h('h2', {}, 'גיבוי'),
      h('p', { class: 'muted' }, 'הנתונים שמורים רק בטלפון הזה. כדאי להוריד גיבוי מדי פעם.'),
      h('div', { class: 'stack' },
        btn('הורדת גיבוי', () => download(new Blob([JSON.stringify(S)], { type: 'application/json' }), `success-plan-backup-${iso(new Date())}.json`)),
        restoreButton()),
      btn('סיום', () => go('home'), 'primary')];
  }
};

function fixDates() {
  if (!S.week.start) S.week.start = iso(new Date());
  if (!S.week.end || S.week.end < S.week.start) S.week.end = nextEnd(S.week.start, S.day);
  save(); render();
}
function schedule() {
  return h('div', { class: 'pair' },
    h('label', { class: 'field' }, h('span', {}, 'יום'), h('select', {
      onchange: e => { S.day = +e.target.value; S.week.end = nextEnd(S.week.start, S.day); save(); render(); }
    }, DAYS.map((d, i) => h('option', { value: i, selected: i === S.day }, d)))),
    h('label', { class: 'field' }, h('span', {}, 'שעה'), h('input', {
      type: 'time', value: S.time, onchange: e => { S.time = e.target.value || '20:00'; e.target.value = S.time; save(); }
    })));
}
function finish() {
  const next = filled(S.next);
  if (!next.length) { notice = 'צריך לפחות משימה אחת לשבוע הבא.'; return render(); }
  undo = JSON.parse(JSON.stringify(S));
  const w = S.week;
  current = { name: S.name, goal: S.goal, value: S.value, start: w.start, end: w.end, tasks: filled(w.tasks), wins: w.wins, dilemmas: w.dilemmas, learned: w.learned, next: next.map(t => t.text.trim()) };
  S.archive.unshift(current);
  S.week = newWeek(S.day, next); S.next = null;
  save(); go('report');
}
function restoreButton() {
  const input = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true, onchange: async e => {
      try {
        const d = JSON.parse(await e.target.files[0].text());
        if (!d.week || !Array.isArray(d.week.tasks) || !Array.isArray(d.archive)) throw 0;
        if (S.ready && !confirm('השחזור יחליף את כל מה ששמור עכשיו. להמשיך?')) return;
        S = upgrade({ ...fresh(), ...d, ready: true }); save(); go('home');
      } catch (x) { alert('זה לא קובץ גיבוי תקין.'); }
    }
  });
  return h('div', {}, btn('שחזור מגיבוי', () => input.click(), 'link'), input);
}
function download(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function calendar() {
  const [hh, mm] = S.time.split(':').map(Number);
  const a = new Date(); a.setHours(hh, mm, 0, 0);
  while (a.getDay() !== S.day || a <= new Date()) a.setDate(a.getDate() + 1);
  const b = new Date(a.getTime() + 30 * 60000);
  const f = d => iso(d).replace(/-/g, '') + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
  const title = 'סיכום שבועי: תוכנית הצלחה', rule = 'RRULE:FREQ=WEEKLY';
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    google: 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${f(a)}/${f(b)}`, recur: rule, ctz: tz }),
    ics: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//success-plan//HE', 'BEGIN:VEVENT', `UID:${uid()}@success-plan`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${f(a)}`, `DTEND:${f(b)}`, rule, `SUMMARY:${title}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
  };
}

/* ---------- הדוח ---------- */
const doneText = d => d === true ? YES : d === false ? NO : 'לא סומן';
function reportText(r) {
  return [`*תוכנית הצלחה*${r.name ? ': ' + r.name : ''}`, `${nice(r.start)} עד ${nice(r.end)}`,
    `*יעד:* ${r.goal || '-'}`, `*ערך מוביל:* ${r.value || '-'}`, '', '*השבוע:*',
    ...r.tasks.map((t, i) => `${i + 1}. ${t.text}: ${doneText(t.done)}${t.say.trim() ? `\n   אומר אחרת: ${t.say.trim()}` : ''}${t.intend.trim() ? `\n   מתכוון אחרת: ${t.intend.trim()}` : ''}`),
    '', `*הוקרות והצלחות:* ${r.wins || '-'}`, `*דילמות:* ${r.dilemmas || '-'}`, `*מה למדתי על התהליך שלי:* ${r.learned || '-'}`,
    '', '*תכנון לשבוע הבא:*', ...r.next.map((t, i) => `${i + 1}. ${t}`)].join('\n');
}
/* שורות הטבלה, משותפות לתמונה ולקובץ Word */
function reportRows(r) {
  const cell = (text, w, o = {}) => ({ text, w, ...o });
  const wide = (label, text) => [cell(label, .24, { bold: true, bg: '#eef4f1' }), cell(text, .76)];
  const head = (...cells) => cells.map(([t, w]) => cell(t, w, { bold: true, bg: '#1d4d43', fg: '#ffffff' }));
  return [
    head([`תוכנית הצלחה${r.name ? ': ' + r.name : ''}`, .5], [`${nice(r.start)} עד ${nice(r.end)}`, .5]),
    wide('יעד', r.goal), wide('ערך מוביל', r.value),
    head(['תכנון', .3], ['האם בוצע?', .2], ['אומר אחרת', .28], ['מתכוון אחרת', .22]),
    ...r.tasks.map((t, i) => [cell(`${i + 1}. ${t.text}`, .3), cell(doneText(t.done), .2, { bold: true, fg: t.done === true ? '#1f7a4d' : t.done === false ? '#b3432b' : '#5a6a64' }), cell(t.say.trim(), .28), cell(t.intend.trim(), .22)]),
    wide('הוקרות והצלחות', r.wins), wide('דילמות', r.dilemmas), wide('מה למדתי על התהליך שלי', r.learned),
    wide('תכנון לשבוע הבא', r.next.map((t, i) => `${i + 1}. ${t}`).join('\n'))
  ];
}

/* קובץ Word של אותה טבלה, נבנה במכשיר בלי ספריות (docx הוא zip של קובצי XML) */
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
function reportDocx(r) {
  const FULL = 10206;   // רוחב הטבלה ב-A4, ביחידות של Word
  const esc = t => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rows = reportRows(r);
  const edges = row => { let x = 0; return row.map(k => (x += Math.round(k.w * 100))); };
  const grid = [...new Set(rows.flatMap(edges))].sort((a, b) => a - b);
  const size = pct => Math.round(pct * FULL / 100);
  const para = (t, k) => `<w:p><w:pPr><w:bidi/><w:spacing w:before="40" w:after="40"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${k.bold ? '<w:b/><w:bCs/>' : ''}<w:color w:val="${(k.fg || '#17231f').slice(1)}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:rtl/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p>`;
  const body = rows.map(row => {
    const ends = edges(row);
    return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + row.map((k, i) => {
      const from = i ? ends[i - 1] : 0, span = grid.filter(e => e > from && e <= ends[i]).length;
      return `<w:tc><w:tcPr><w:tcW w:w="${size(ends[i] - from)}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${k.bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${k.bg.slice(1)}"/>` : ''}</w:tcPr>${String(k.text === '' ? '' : k.text || '-').split('\n').map(t => para(t, k)).join('')}</w:tc>`;
    }).join('') + '</w:tr>';
  }).join('');
  const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="9FB0A9"/>`).join('');
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  return new Blob([zip({
    '[Content_Types].xml': `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${DOCX}.main+xml"/></Types>`,
    '_rels/.rels': `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/document.xml': `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="${FULL}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid.map((e, i) => `<w:gridCol w:w="${size(e - (i ? grid[i - 1] : 0))}"/>`).join('')}</w:tblGrid>${body}</w:tbl><w:p><w:pPr><w:bidi/></w:pPr></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="708" w:footer="708" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`
  })], { type: DOCX });
}
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  const crc = bytes => {
    let c = ~0;
    for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; }
    return ~c >>> 0;
  };
  const pack = fields => {   // [גודל בבתים, ערך]
    const v = new DataView(new ArrayBuffer(fields.reduce((n, f) => n + f[0], 0)));
    let o = 0;
    for (const [n, x] of fields) { n === 2 ? v.setUint16(o, x, true) : v.setUint32(o, x, true); o += n; }
    return new Uint8Array(v.buffer);
  };
  let at = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = enc.encode(path), data = enc.encode(text);
    const meta = [[2, 20], [2, 0], [2, 0], [2, 0], [2, 33], [4, crc(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
    const local = pack([[4, 0x04034b50], ...meta]);
    dir.push(pack([[4, 0x02014b50], [2, 20], ...meta, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), name);
    parts.push(local, name, data);
    at += local.length + name.length + data.length;
  }
  const size = dir.reduce((n, d) => n + d.length, 0), count = Object.keys(files).length;
  const all = [...parts, ...dir, pack([[4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, at], [2, 0]])];
  const out = new Uint8Array(all.reduce((n, d) => n + d.length, 0));
  let o = 0;
  for (const d of all) { out.set(d, o); o += d.length; }
  return out;
}

function drawReport(r) {
  const W = 1080, M = 30, P = 18, LH = 42, TW = W - 2 * M;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const font = bold => `${bold ? '700' : '400'} 30px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif`;
  const wrap = (s, width, bold) => {
    g.font = font(bold);
    const out = [];
    for (const para of String(s || '-').split('\n')) {
      let line = '';
      for (let word of para.split(/\s+/)) {
        if (line && g.measureText(line + ' ' + word).width > width) { out.push(line); line = ''; }
        while (g.measureText(word).width > width) {   // מילה ארוכה, למשל קישור
          let n = word.length; while (n > 1 && g.measureText(word.slice(0, n)).width > width) n--;
          out.push(word.slice(0, n)); word = word.slice(n);
        }
        line = line ? line + ' ' + word : word;
      }
      out.push(line);
    }
    return out;
  };
  const rows = reportRows(r);
  for (const row of rows) {
    for (const k of row) k.lines = k.text === '' ? [''] : wrap(k.text, k.w * TW - 2 * P, k.bold);
    row.h = Math.max(...row.map(k => k.lines.length)) * LH + 2 * P;
  }
  c.width = W; c.height = rows.reduce((s, x) => s + x.h, 0) + 2 * M;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, c.height);
  g.direction = 'rtl'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.strokeStyle = '#9fb0a9'; g.lineWidth = 2;
  let y = M;
  for (const row of rows) {
    let x = W - M;
    for (const k of row) {
      const w = k.w * TW;
      if (k.bg) { g.fillStyle = k.bg; g.fillRect(x - w, y, w, row.h); }
      g.strokeRect(x - w, y, w, row.h);
      g.fillStyle = k.fg || '#17231f'; g.font = font(k.bold);
      k.lines.forEach((l, i) => g.fillText(l, x - P, y + P + LH * (i + .5)));
      x -= w;
    }
    y += row.h;
  }
  return c;
}

/* ---------- ציור המסך ---------- */
function render() {
  $('#top').replaceChildren(h('div', {},
    h('label', { for: 'goal' }, 'היעד שלי'), area(S, 'goal', { id: 'goal', placeholder: 'מה היעד?' }),
    h('label', { for: 'value' }, 'הערך המוביל'), area(S, 'value', { id: 'value', placeholder: 'אני...' })));
  $('#main').replaceChildren(...views[view]().filter(Boolean));
  document.querySelectorAll('textarea').forEach(grow);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && view === 'home') render(); });
addEventListener('resize', () => document.querySelectorAll('textarea').forEach(grow));
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
