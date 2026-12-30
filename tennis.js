const $ = id => document.getElementById(id), OPEN = 6 * 60, CLOSE = 22 * 60
const clock = m => `${(m / 60 | 0) % 12 || 12}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''} ${m < 720 ? 'AM' : 'PM'}`
const pacific = d => { // date and minutes after midnight in Berkeley, wherever the reader is
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Los_Angeles', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'}).formatToParts(d).map(x => [x.type, x.value]))
  return [`${p.year}-${p.month}-${p.day}`, +p.hour * 60 + +p.minute]
}
const dollars = f => f.map(x => '$' + x).join(' to ')
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
// Nearest to downtown Berkeley first, by the coordinates of OpenStreetMap (Berkeley) and the booking pages (Oakland)
const NEAR = ['Willard Park', 'Live Oak Park', 'Grove Park', 'Strawberry Creek Park', 'Berkeley Rose Garden', 'Cedar Rose Park', 'San Pablo Park', 'James Kenney Park', 'Bushrod', 'Chabot', 'Mosswood', 'Montclair', 'de Fremery', 'Montclair Senior', 'Davie', 'Athol Plaza', 'Dimond']
// Courts on the city's list that cannot be booked online
const WALKUP = {'Grove Park': 1, 'Berkeley Rose Garden': 1, 'Cedar Rose Park': 1}
let data, today, now, day, time

const dayName = d => {
  const gap = Math.round((Date.parse(d) - Date.parse(today)) / 864e5)
  return gap === 0 ? 'today' : gap === 1 ? 'tomorrow' : 'on ' + new Date(d + 'T12:00Z').toLocaleDateString('en-US', {weekday: 'long', timeZone: 'UTC'})
}
const rank = p => (NEAR.indexOf(p.name) + 1) || 99
const parks = () => data.parks.filter(p => !$('city').value || p.city === $('city').value).sort((a, b) => rank(a) - rank(b))

function fillTimes() {
  const first = day === today ? Math.max(OPEN, Math.ceil(now / 30) * 30) : OPEN
  if (time < first) time = first
  $('time').replaceChildren(...Array.from({length: (CLOSE - 60 - first) / 30 + 1}, (_, i) => new Option(clock(first + i * 30), first + i * 30)))
  $('time').value = time
}

const free = c => c.free[day].find(([a, b]) => a <= time && b >= time + 60)
const el = (tag, cls, ...inside) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside); return e }
const link = (text, url) => { const a = el('a', '', text); a.href = url; return a }
const price = p => dollars(p.fee[p.city === 'Berkeley' ? 0 : 1]) // what a Berkeley resident pays

const range = ([a, b]) => { // 2:30–5 PM, 10 AM–5 PM
  if (day === today) a = Math.max(a, Math.ceil(now / 30) * 30)
  return `${(a < 720) === (b < 720) ? clock(a).slice(0, -3) : clock(a)}–${clock(b)}`
}
function say(p) { // when the courts are free around the chosen time, or else next
  const out = el('span', 'say')
  let found = p.courts.filter(free).map(c => [c, free(c)])
  if (!found.length) {
    const later = p.courts.flatMap(c => c.free[day].filter(([a, b]) => a > time && b >= a + 60).slice(0, 1).map(f => [c, f])), first = Math.min(...later.map(([, f]) => f[0]))
    found = later.filter(([, f]) => f[0] === first)
    if (found.length) out.append('Next ')
  }
  const groups = Object.values(Object.groupBy(found, ([, f]) => range(f)))
  groups.forEach((g, i) => {
    const no = g.map(([c]) => c.name.replace(/^Tennis Court ?/, '') || 'Court')
    const which = el('span', 'no')
    if (g[0][0].url) g.forEach(([c], k) => which.append(k ? ' ' : '', link(no[k], c.url)))
    else which.append(no.length > 2 ? `${no[0]} to ${no.at(-1)}` : no.join(' '))
    const part = el('span', 'part', which); out.append(part, ' ')
    part.append(range(g[0][1]) + (i < groups.length - 1 || WALKUP[p.name] ? ',' : ''))
  })
  if (WALKUP[p.name]) out.append(el('span', 'part', `+${WALKUP[p.name]} walk-up`))
  return out
}

function draw() {
  fillTimes()
  const at = m => (m - OPEN) / (CLOSE - OPEN), pct = m => at(m) * 100 + '%', shown = parks()
  const total = shown.flatMap(p => p.courts).filter(free).length, when = `at ${clock(time)} ${dayName(day)}`
  $('answer').replaceChildren(el('b', '', total ? `${count(total, 'court')} ${total === 1 ? 'is' : 'are'} free ${when}.` : `No court is free for a full hour ${when}.`))

  const box = $('chart'), hours = el('div'); box.replaceChildren(); box.style.setProperty('--at', at(time))
  for (let h = OPEN; h <= CLOSE; h += 180) if (Math.abs(h - time) > 100) { const s = el('span', '', clock(h)); s.style.left = pct(h); hours.append(s) }
  const pick = el('span', 'pick', clock(time)); pick.style.left = pct(time); hours.append(pick)
  box.append(el('div', 'scale small', el('b'), hours, el('b')), el('div', 'line'))

  for (const p of shown) {
    const plot = el('div', 'plot')
    for (const c of p.courts) {
      const line = el('div', 'court')
      for (const [a0, b0] of c.free[day]) {
        const a = Math.max(a0, OPEN, day === today ? now : 0), b = Math.min(b0, CLOSE)
        if (a >= b) continue
        const i = el('i', a0 <= time && b0 >= time + 60 ? 'on' : ''); i.style.left = pct(a); i.style.width = (at(b) - at(a)) * 100 + '%'; line.append(i)
      }
      plot.append(line)
    }
    plot.setAttribute('role', 'img')
    plot.setAttribute('aria-label', `Free at ${p.name}: ` + p.courts.map(c => `${c.name || 'court'} ${c.free[day].map(([a, b]) => `${clock(a)} to ${clock(b)}`).join(', ') || 'none'}`).join('; '))
    box.append(el('div', 'row', el('span', 'name', p.url ? link(p.name, p.url) : p.name, el('span', '', price(p))), plot, say(p)))
  }
}

let held // the plot column, while the line is dragged
const move = e => {
  const t = Math.min(Math.max(Math.round((OPEN + (e.clientX - held.left) / held.width * (CLOSE - OPEN) - 15) / 30) * 30, OPEN), CLOSE - 60)
  if (t !== time) { time = t; draw() }
}
$('chart').onpointerdown = e => { const p = e.target.closest('.plot'); if (p) { held = p.getBoundingClientRect(); move(e) } }
addEventListener('pointermove', e => { if (held) move(e) })
addEventListener('pointerup', () => { held = null }); addEventListener('pointercancel', () => { held = null })

fetch('data.json', {cache: 'no-cache'}).then(r => r.json()).then(d => {
  data = d; [today, now] = pacific(new Date())
  const days = data.days.filter(x => x > today || x === today && now <= CLOSE - 60)
  const [checkedDay, checkedAt] = pacific(new Date(data.checked)), age = Math.round((Date.now() - Date.parse(data.checked)) / 36e5)
  $('checked').textContent = `Checked at ${clock(checkedAt)} ${checkedDay === today ? 'today' : 'on ' + checkedDay}.${age >= 1 ? ` That was ${count(age, 'hour')} ago, so confirm on the booking page.` : ''}`
  if (!days.length) { $('answer').textContent = 'The free hours are out of date. Please use the booking pages below.'; return }
  day = days[0]; time = day === today ? 0 : 9 * 60
  $('day').replaceChildren(...days.map(x => new Option(dayName(x), x)))
  $('day').onchange = () => { day = $('day').value; draw() }
  $('time').onchange = () => { time = +$('time').value; draw() }
  $('city').onchange = draw
  draw()
}, () => { $('answer').textContent = 'The free hours did not load. Please reload the page.' })
