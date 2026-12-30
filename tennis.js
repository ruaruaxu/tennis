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
// Courts on Berkeley's list that cannot be booked online, and parks without lights, which the cities still let you book after dark
const WALKUP = {'Grove Park': 1, 'Berkeley Rose Garden': 1, 'Cedar Rose Park': 1}
const DARK = ['Berkeley Rose Garden', 'Cedar Rose Park', 'Chabot', 'Athol Plaza']
const NS = 'http://www.w3.org/2000/svg', svg = (tag, o, ...inside) => { const e = document.createElementNS(NS, tag); for (const k in o) e.setAttribute(k, o[k]); e.append(...inside); return e }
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
function sunset(d) { // in Berkeley, in minutes after midnight, to within a few minutes
  const rad = Math.PI / 180, midnight = Date.parse(d), n = (midnight - Date.parse(d.slice(0, 4) + '-01-01')) / 864e5 + 1, B = 2 * Math.PI * (n - 81) / 364
  const tilt = 23.45 * rad * Math.sin(2 * Math.PI * (284 + n) / 365), late = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B)
  const half = Math.acos((Math.sin(-.833 * rad) - Math.sin(37.87 * rad) * Math.sin(tilt)) / (Math.cos(37.87 * rad) * Math.cos(tilt))) / rad
  return pacific(new Date(midnight + (720 + 4 * 122.27 - late + 4 * half) * 6e4))[1]
}

const dark = d => Math.round((sunset(d) + 30) / 30) * 30 // too dark to play without lights, about half an hour after sunset

function map(shown) { // a dot for every park, blue like its name when a court is free
  const m = $('map')
  m.setAttribute('viewBox', `0 0 ${MAP.w} ${MAP.h}`)
  const u = 1 / (m.getScreenCTM()?.a || 1) // one pixel, in the units of the map
  m.replaceChildren(svg('path', {class: 'shore', d: MAP.shore}))
  for (const [p, row, n] of shown) {
    const [x, y] = MAP.at[p.name], name = row.querySelector('a'), right = x > 600; name.classList.add('park')
    const a = svg('a', {href: name.href, class: n ? 'yes' : '', 'aria-label': p.name}, svg('circle', {cx: x, cy: y, r: 9 * u}), svg('text', {x: right ? x - 14 * u : x + 14 * u, y: y + 5 * u, 'font-size': 15 * u, 'stroke-width': 4 * u, 'text-anchor': right ? 'end' : 'start'}, p.name))
    a.onpointerenter = () => row.classList.add('hi'); a.onpointerleave = () => row.classList.remove('hi')
    row.onpointerenter = () => { a.classList.add('hi'); m.append(a) }; row.onpointerleave = () => a.classList.remove('hi')
    m.append(a)
  }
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
  if (!dragged) { const hint = el('span', 'pull'); hint.innerHTML = '<u>←</u> Drag the box 🎾 <u>→</u>'; hint.setAttribute('aria-hidden', 'true'); hint.style.setProperty('--x', pick.style.left); hours.append(hint) }
  box.append(el('div', 'scale small', el('span', 'name'), hours, el('span', 'say')), el('div', 'line'))

  const pins = [], dusk = sunset(day); box.style.setProperty('--dusk', Math.min(Math.max(at(dusk), 0), 1) * 100 + '%')
  for (const p of shown) {
    const plot = el('div', 'plot'), runs = hoursOpen(p), courts = p.courts.filter(c => free(c)), n = courts.length
    for (const [a, z] of runs) { const i = el('i'); i.style.left = pct(a); i.style.width = (at(z) - at(a)) * 100 + '%'; plot.append(i) }
    if (n) { const box = el('b', '', n); box.style.left = pct(time); box.style.width = (at(end) - at(time)) * 100 + '%'; plot.append(box) } // like a box plot: the hours to play are the box
    plot.setAttribute('role', 'img')
    plot.setAttribute('aria-label', `${p.name}: ${n} free ${when}. Some court is free ${runs.map(([a, z]) => `${clock(a)} to ${clock(z)}`).join(', ') || 'at no time'}`)
    const note = DARK.includes(p.name) && end > dark(day) ? 'no lights' : WALKUP[p.name] ? `+${WALKUP[p.name]} walk-up` : ''
    const say = el('span', 'say small', note)
    box.append(el('div', n ? 'row' : 'row full', el('span', 'name', el('span', n ? 'yes' : '', link(p.name, p.url || (courts[0] || p.courts[0]).url)), el('span', '', price(p) + '/hr')), plot, say)); pins.push([p, box.lastChild, n])
  }
  map(pins)
  const mark = el('span', '', `Sunset ${clock(dusk)}`), foot = el('div'); mark.style.left = pct(dusk)
  if (dusk > start) foot.append(mark)
  box.append(el('div', 'scale small', el('span', 'name'), foot, el('span', 'say')))
}

// Drag the box to move the hours, its sides to change one end, and anywhere else to draw new ones
let held
var dragged // the hint has done its work
const spot = (e, r) => from() + (e.clientX - r.left) / r.width * (CLOSE - from()) // the minute under the pointer
const snap = m => Math.min(Math.max(Math.round(m / 30) * 30, soonest()), CLOSE)
function grip(e, r) {
  const m = spot(e, r), near = (e.pointerType === 'touch' ? 14 : 7) / r.width * (CLOSE - from())
  return Math.abs(m - time) < near && m < (time + end) / 2 ? 'time' : Math.abs(m - end) < near ? 'end' : m > time && m < end ? 'box' : 'new'
}
$('chart').onpointerdown = e => {
  const p = e.target.closest('.plot'); if (!p || e.button) return
  const r = p.getBoundingClientRect()
  held = {r, part: grip(e, r), at: spot(e, r), time, end}
  $('chart').setPointerCapture(e.pointerId) // the rows are drawn again on every step, the chart stays
}
$('chart').onpointermove = e => {
  if (!held) { // show what a drag would do
    const p = e.target.closest('.plot'); if (p) p.style.cursor = {time: 'ew-resize', end: 'ew-resize', box: 'grab', new: 'crosshair'}[grip(e, p.getBoundingClientRect())]
    return
  }
  const m = spot(e, held.r); let a = held.time, b = held.end
  if (Math.abs(m - held.at) * held.r.width / (CLOSE - from()) < 4 && !held.moved) return
  held.moved = true
  if (held.part === 'time') a = Math.min(snap(m), b - 60)
  else if (held.part === 'end') b = Math.max(snap(m), a + 60)
  else if (held.part === 'box') { const length = b - a; a = Math.min(snap(a + m - held.at), CLOSE - length); b = a + length }
  else { a = Math.min(snap(Math.min(m, held.at)), CLOSE - 60); b = Math.max(snap(Math.max(m, held.at)), a + 60) }
  if (a !== time || b !== end) { dragged = true; time = a; end = b; draw() }
}
$('chart').onpointerup = () => { // a click beside the box brings it there
  if (held && !held.moved && held.part === 'new') { const length = end - time; time = Math.min(snap(held.at - length / 2), CLOSE - length); end = time + length; draw() }
  held = null
}
$('chart').onpointercancel = () => { held = null }

fetch('data.json', {cache: 'no-cache'}).then(r => r.json()).then(d => {
  data = d; [today, now] = pacific(new Date())
  for (const p of data.parks) if (DARK.includes(p.name)) for (const c of p.courts) for (const x of data.days)
    c.free[x] = c.free[x].map(([a, b]) => [a, Math.min(b, dark(x))]).filter(([a, b]) => b - a >= 60)
  const days = data.days.filter(x => x > today || x === today && now <= CLOSE - 60)
  const [checkedDay, checkedAt] = pacific(new Date(data.checked)), age = Math.round((Date.now() - Date.parse(data.checked)) / 36e5)
  $('checked').textContent = `Checked at ${clock(checkedAt)} ${checkedDay === today ? 'today' : 'on ' + checkedDay}${age >= 1 ? `, ${count(age, 'hour')} ago` : ''}.`
  if (!days.length) { $('answer').textContent = 'The free hours are out of date. Please use the booking pages below.'; return }
  day = days[0]; time = day === today ? 0 : 9 * 60; end = time + 120
  $('day').replaceChildren(...days.map(x => new Option(dayName(x), x)))
  $('day').onchange = () => { day = $('day').value; draw() }
  $('time').onchange = () => { const length = end - time; time = +$('time').value; end = time + length; draw() }
  $('end').onchange = () => { end = +$('end').value; draw() }
  $('city').onchange = draw
  draw()
}, () => { $('answer').textContent = 'The free hours did not load. Please reload the page.' })
onresize = () => data && draw()
