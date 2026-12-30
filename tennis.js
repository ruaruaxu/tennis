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
let data, today, now, day, time

const dayName = d => {
  const gap = Math.round((Date.parse(d) - Date.parse(today)) / 864e5)
  return gap === 0 ? 'today' : gap === 1 ? 'tomorrow' : 'on ' + new Date(d + 'T12:00Z').toLocaleDateString('en-US', {weekday: 'long', timeZone: 'UTC'})
}
const rank = p => (NEAR.indexOf(p.name) + 1) || 99
const parks = () => data.parks.filter(p => !$('city').value || p.city === $('city').value).sort((a, b) => rank(a) - rank(b))

function fillTimes() {
  const first = soonest()
  if (time < first) time = first
  $('time').replaceChildren(...Array.from({length: (CLOSE - 60 - first) / 30 + 1}, (_, i) => new Option(clock(first + i * 30), first + i * 30)))
  $('time').value = time
}

const free = c => c.free[day].find(([a, b]) => a <= time && b >= time + 60)
const el = (tag, cls, ...inside) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside); return e }
const link = (text, url) => { const a = el('a', '', text); a.href = url; return a }
const price = p => dollars(p.fee[p.city === 'Berkeley' ? 0 : 1]) // what a Berkeley resident pays
const soonest = () => day === today ? Math.max(OPEN, Math.ceil(now / 30) * 30) : OPEN
const from = () => Math.min(Math.floor(soonest() / 60) * 60, CLOSE - 240) // the chart leaves out the hours that have passed
const range = ([a, b]) => { // 2:30–5 PM, 10 AM–5 PM
  return `${(a < 720) === (b < 720) ? clock(a).slice(0, -3) : clock(a)}–${clock(b)}`
}

function hoursOpen(p) { // when at least one court is free, as [from, to]
  const out = []
  for (const [a, b] of p.courts.flatMap(c => c.free[day]).map(([a, b]) => [Math.max(a, soonest()), b]).filter(([a, b]) => a < b).sort((x, y) => x[0] - y[0])) {
    if (out.length && a <= out.at(-1)[1]) out.at(-1)[1] = Math.max(out.at(-1)[1], b); else out.push([a, b])
  }
  return out
}
function best(p) { // the court that stays free longest from the chosen time, or else the next one to come free
  const open = p.courts.filter(free).map(c => [c, free(c)]).sort((a, b) => b[1][1] - a[1][1])[0]
  if (open) return {court: open[0], text: range([time, open[1][1]]), until: open[1][1]}
  const later = p.courts.flatMap(c => c.free[day].filter(([a, b]) => a > time && b >= a + 60).map(f => [c, f])).sort((a, b) => a[1][0] - b[1][0] || b[1][1] - a[1][1])[0]
  return later ? {court: later[0], text: `from ${clock(later[1][0])}`} : {court: p.courts[0], text: 'none'}
}

function draw() {
  fillTimes()
  const start = from(), at = m => (m - start) / (CLOSE - start), pct = m => at(m) * 100 + '%', shown = parks()
  const total = shown.flatMap(p => p.courts).filter(free).length, when = `at ${clock(time)} ${dayName(day)}`
  $('answer').replaceChildren(el('b', '', total ? `${count(total, 'court')} ${total === 1 ? 'is' : 'are'} free ${when}.` : `No court is free for a full hour ${when}.`))

  const box = $('chart'), hours = el('div'), step = CLOSE - start > 600 ? 180 : CLOSE - start > 300 ? 120 : 60
  box.replaceChildren(); box.style.setProperty('--at', at(time)); box.style.setProperty('--step', step / (CLOSE - start))
  for (let h = start; h <= CLOSE; h += step) if (Math.abs(h - time) > (CLOSE - start) / 9) { const s = el('span', '', clock(h)); s.style.left = pct(h); hours.append(s) }
  const pick = el('span', 'pick', clock(time)); pick.style.left = pct(time); hours.append(pick)
  box.append(el('div', 'scale small', el('span', 'name'), hours, el('span', 'say', 'You can play')), el('div', 'line'))

  for (const p of shown) {
    const plot = el('div', 'plot'), b = best(p), runs = hoursOpen(p), n = p.courts.filter(free).length
    const bar = (cls, a, z) => { const i = el('i', cls); i.style.left = pct(a); i.style.width = (at(z) - at(a)) * 100 + '%'; plot.append(i) }
    for (const [a, z] of runs) bar('', a, z)
    if (n) { bar('mine', time, b.until); const dot = el('b', '', n); dot.style.left = pct(time); plot.append(dot) }
    plot.setAttribute('role', 'img')
    plot.setAttribute('aria-label', `${p.name}: ${n} free ${when}. Some court is free ${runs.map(([a, z]) => `${clock(a)} to ${clock(z)}`).join(', ') || 'at no time'}`)
    const say = el('span', 'say', el(n ? 'b' : 'span', '', b.text))
    box.append(el('div', 'row', el('span', 'name', link(p.name, p.url || b.court.url), el('span', '', price(p))), plot, say))
  }
}

let held // the plot column, while the line is dragged
const move = e => {
  const t = Math.min(Math.max(Math.round((from() + (e.clientX - held.left) / held.width * (CLOSE - from())) / 30) * 30, soonest()), CLOSE - 60)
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
