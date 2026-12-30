const $ = id => document.getElementById(id), OPEN = 6 * 60, CLOSE = 22 * 60
const clock = m => `${(m / 60 | 0) % 12 || 12}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''} ${m < 720 ? 'AM' : 'PM'}`
const pacific = d => { // date and minutes after midnight in Berkeley, wherever the reader is
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Los_Angeles', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'}).formatToParts(d).map(x => [x.type, x.value]))
  return [`${p.year}-${p.month}-${p.day}`, +p.hour * 60 + +p.minute]
}
const dollars = f => f.map(x => '$' + x).join(' to ')
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
let data, today, now, day, time

const dayName = d => {
  const gap = Math.round((Date.parse(d) - Date.parse(today)) / 864e5)
  return gap === 0 ? 'today' : gap === 1 ? 'tomorrow' : 'on ' + new Date(d + 'T12:00Z').toLocaleDateString('en-US', {weekday: 'long', timeZone: 'UTC'})
}
const parks = () => data.parks.filter(p => !$('city').value || p.city === $('city').value)

function fillTimes() {
  const first = day === today ? Math.max(OPEN, Math.ceil(now / 30) * 30) : OPEN
  if (time < first) time = first
  $('time').replaceChildren(...Array.from({length: (CLOSE - 60 - first) / 30 + 1}, (_, i) => new Option(clock(first + i * 30), first + i * 30)))
  $('time').value = time
}

function answer() {
  const box = $('answer'); box.replaceChildren()
  const found = parks().map(p => ({...p, open: p.courts.flatMap(c => {
    const span = c.free[day].find(([a, b]) => a <= time && b >= time + 60)
    return span ? [{...c, until: span[1]}] : []
  })})).filter(p => p.open.length)
  const total = found.reduce((n, p) => n + p.open.length, 0), when = `at ${clock(time)} ${dayName(day)}`
  const lead = document.createElement('p'), strong = document.createElement('b')
  strong.textContent = total ? `${count(total, 'court')} ${total === 1 ? 'is' : 'are'} free for an hour or more ${when}.` : `No court is free for a full hour ${when}.`
  lead.append(strong); box.append(lead)
  for (const city of ['Berkeley', 'Oakland']) {
    const here = found.filter(p => p.city === city)
    if (!here.length) continue
    const h = document.createElement('h3'), list = document.createElement('ul')
    const fees = data.parks.filter(p => p.city === city).map(p => p.fee), usual = fees.toSorted((a, b) => fees.filter(f => String(f) === String(b)).length - fees.filter(f => String(f) === String(a)).length)[0], price = f => `${dollars(f[0])} an hour, ${dollars(f[1])} for non-residents`
    h.append(city, el('span', `, ${price(usual)}`))
    for (const p of here) {
      const li = document.createElement('li'), name = document.createElement('span'), no = document.createElement('span')
      no.className = 'no'
      if (p.url) name.append(link(p.name, p.url)); else name.textContent = p.name
      for (const until of [...new Set(p.open.map(c => c.until))]) {
        for (const c of p.open.filter(c => c.until === until)) {
          const label = c.name.replace(/^Tennis Court ?/, '') || '1 court'
          no.append(c.url ? link(label, c.url) : label, ' ')
        }
        no.append(`until ${clock(until)}. `)
      }
      if (String(p.fee) !== String(usual)) no.append(`${price(p.fee)}.`)
      li.append(name, no); list.append(li)
    }
    box.append(h, list)
  }
}
const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e }
function link(text, url) { const a = document.createElement('a'); a.href = url; a.textContent = text; return a }

function chart() {
  const at = m => (m - OPEN) / (CLOSE - OPEN) * 100
  const name = dayName(day).replace(/^on /, '')
  $('title').textContent = `${name[0].toUpperCase()}${name.slice(1)}, ${new Date(day + 'T12:00Z').toLocaleDateString('en-US', {month: 'long', day: 'numeric', timeZone: 'UTC'})}`
  const box = $('chart'); box.replaceChildren(); box.style.setProperty('--at', at(time) + '%')
  const scale = document.createElement('div'), hours = document.createElement('div')
  scale.className = 'scale small'; scale.append(document.createElement('b'), hours)
  for (let h = OPEN; h <= CLOSE; h += 180) { const s = document.createElement('span'); s.style.left = at(h) + '%'; s.textContent = clock(h); hours.append(s) }
  box.append(scale)
  let city
  for (const p of parks()) {
    if (p.city !== city) { city = p.city; const h = document.createElement('h3'); h.textContent = city; box.append(h) }
    const row = document.createElement('div'), label = document.createElement('span'), plot = document.createElement('div')
    row.className = 'row'; plot.className = 'plot'; label.textContent = p.name
    for (const c of p.courts) {
      const line = document.createElement('div'); line.className = 'court'
      for (let [a, b] of c.free[day]) {
        a = Math.max(a, OPEN, day === today ? now : 0); b = Math.min(b, CLOSE)
        if (a >= b) continue
        const i = document.createElement('i'); i.style.left = at(a) + '%'; i.style.width = at(b) - at(a) + '%'; line.append(i)
      }
      plot.append(line)
    }
    const free = p.courts.map((c, i) => `court ${i + 1}: ${c.free[day].map(([a, b]) => `${clock(a)} to ${clock(b)}`).join(', ') || 'none'}`).join('; ')
    plot.setAttribute('role', 'img'); plot.setAttribute('aria-label', `Free at ${p.name}, ${free}`)
    plot.onclick = e => {
      const r = plot.getBoundingClientRect(), m = OPEN + (e.clientX - r.left) / r.width * (CLOSE - OPEN)
      time = Math.min(Math.floor(m / 30) * 30, CLOSE - 60); draw()
    }
    row.append(label, plot); box.append(row)
  }
}
function draw() { fillTimes(); answer(); chart() }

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
