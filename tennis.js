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
let data, today, now, day, time, end // the hours to play, from time to end, in minutes after midnight

const dayName = d => {
  const gap = Math.round((Date.parse(d) - Date.parse(today)) / 864e5)
  return gap === 0 ? 'today' : gap === 1 ? 'tomorrow' : 'on ' + new Date(d + 'T12:00Z').toLocaleDateString('en-US', {weekday: 'long', timeZone: 'UTC'})
}
const rank = p => (NEAR.indexOf(p.name) + 1) || 99
const parks = () => data.parks.filter(p => !$('city').value || p.city === $('city').value).sort((a, b) => rank(a) - rank(b))

const times = (id, a, b, v) => { $(id).replaceChildren(...Array.from({length: (b - a) / 30 + 1}, (_, i) => new Option(clock(a + i * 30), a + i * 30))); $(id).value = v }
function fillTimes() { // at least an hour, within the hours that are left
  const length = Math.max(60, end - time)
  time = Math.min(Math.max(time, soonest()), CLOSE - 60); end = Math.min(time + length, CLOSE)
  times('time', soonest(), CLOSE - 60, time); times('end', time + 60, CLOSE, end)
}

const free = (c, a = time, b = end) => c.free[day].some(([x, y]) => x <= a && y >= b)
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
function instead(p) { // the closest start at which one court is free for just as long
  const length = end - time, starts = []
  for (let t = soonest(); t + length <= CLOSE; t += 30) if (p.courts.some(c => free(c, t, t + length))) starts.push(t)
  const t = starts.sort((a, b) => Math.abs(a - time) - Math.abs(b - time))[0]
  return t === undefined ? 'none' : 'or ' + range([t, t + length])
}

function draw() {
  fillTimes()
  const start = from(), at = m => (m - start) / (CLOSE - start), pct = m => at(m) * 100 + '%', shown = parks()
  const total = shown.flatMap(p => p.courts).filter(c => free(c)).length, when = `from ${range([time, end]).replace('–', ' to ')} ${dayName(day)}`
  $('answer').replaceChildren(el('b', '', total ? `${count(total, 'court')} ${total === 1 ? 'is' : 'are'} free ${when}.` : `No court is free ${when}.`))

  const box = $('chart'), hours = el('div'), step = CLOSE - start > 600 ? 180 : CLOSE - start > 300 ? 120 : 60
  box.replaceChildren(); box.style.setProperty('--at', at(time)); box.style.setProperty('--to', at(end)); box.style.setProperty('--step', step / (CLOSE - start))
  for (let h = start; h <= CLOSE; h += step) if (Math.abs(h - (time + end) / 2) > (CLOSE - start) / 7) { const s = el('span', '', clock(h)); s.style.left = pct(h); hours.append(s) }
  const pick = el('span', 'pick', range([time, end])); pick.style.left = pct((time + end) / 2); hours.append(pick)
  box.append(el('div', 'scale small', el('span', 'name'), hours, el('span', 'say')), el('div', 'line'))

  for (const p of shown) {
    const plot = el('div', 'plot'), runs = hoursOpen(p), courts = p.courts.filter(c => free(c)), n = courts.length
    for (const [a, z] of runs) { const i = el('i'); i.style.left = pct(a); i.style.width = (at(z) - at(a)) * 100 + '%'; plot.append(i) }
    if (n) { const dot = el('b', '', n); dot.style.left = pct((time + end) / 2); plot.append(dot) }
    plot.setAttribute('role', 'img')
    plot.setAttribute('aria-label', `${p.name}: ${n} free ${when}. Some court is free ${runs.map(([a, z]) => `${clock(a)} to ${clock(z)}`).join(', ') || 'at no time'}`)
    box.append(el('div', 'row', el('span', 'name', link(p.name, p.url || (courts[0] || p.courts[0]).url), el('span', '', price(p))), plot, el('span', 'say', n ? '' : instead(p))))
  }
}

let held // the plot and the minute where the drag began
const minute = e => Math.min(Math.max(Math.round((from() + (e.clientX - held.left) / held.width * (CLOSE - from())) / 30) * 30, soonest()), CLOSE)
$('chart').onpointerdown = e => { // a click moves the hours, a drag draws new ones
  const p = e.target.closest('.plot'); if (!p) return
  const r = p.getBoundingClientRect(); held = {left: r.left, width: r.width}; held.at = minute(e)
}
addEventListener('pointermove', e => {
  if (!held) return
  const m = minute(e); if (m === held.at && !held.moved) return
  held.moved = true
  const a = Math.min(held.at, m, CLOSE - 60), b = Math.max(held.at, m, a + 60)
  if (a !== time || b !== end) { time = a; end = b; draw() }
})
addEventListener('pointerup', () => { if (held && !held.moved) { const length = end - time; time = Math.min(held.at, CLOSE - length); end = time + length; draw() } held = null })
addEventListener('pointercancel', () => { held = null })

fetch('data.json', {cache: 'no-cache'}).then(r => r.json()).then(d => {
  data = d; [today, now] = pacific(new Date())
  const days = data.days.filter(x => x > today || x === today && now <= CLOSE - 60)
  const [checkedDay, checkedAt] = pacific(new Date(data.checked)), age = Math.round((Date.now() - Date.parse(data.checked)) / 36e5)
  $('checked').textContent = `Checked at ${clock(checkedAt)} ${checkedDay === today ? 'today' : 'on ' + checkedDay}.${age >= 1 ? ` That was ${count(age, 'hour')} ago, so confirm on the booking page.` : ''}`
  if (!days.length) { $('answer').textContent = 'The free hours are out of date. Please use the booking pages below.'; return }
  day = days[0]; time = day === today ? 0 : 9 * 60; end = time + 120
  $('day').replaceChildren(...days.map(x => new Option(dayName(x), x)))
  $('day').onchange = () => { day = $('day').value; draw() }
  $('time').onchange = () => { const length = end - time; time = +$('time').value; end = time + length; draw() }
  $('end').onchange = () => { end = +$('end').value; draw() }
  $('city').onchange = draw
  draw()
}, () => { $('answer').textContent = 'The free hours did not load. Please reload the page.' })
