"""Read the free hours of public tennis courts in Berkeley and Oakland and write them to data.json.

Only pages that anyone can open without signing in are read. Albany's booking site turns automated
readers away, so its courts are listed in index.html without times.
"""
import base64, datetime as dt, http.cookiejar, json, re, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo

PT = ZoneInfo('America/Los_Angeles')
NOW = dt.datetime.now(PT)
DAYS = [(NOW.date() + dt.timedelta(days=i)).isoformat() for i in range(3)]


def session():
    s = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    s.addheaders = [('User-Agent', 'Mozilla/5.0 (compatible; tennis-court-times/1.0)')]
    return s


def get(s, url):
    with s.open(url, timeout=60) as r:
        return r.read().decode('utf-8')


def ajax(s, url, form=None):
    data = None if form is None else urllib.parse.urlencode(form, True).encode()
    req = urllib.request.Request(url, data, {'X-Requested-With': 'XMLHttpRequest'})
    with s.open(req, timeout=60) as r:
        return json.load(r)


def join(spans):
    """Merge touching or overlapping [start, end] pairs, in minutes after midnight."""
    out = []
    for a, b in sorted(spans):
        if out and a <= out[-1][1]:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


# ------------------------------------------------------------------ Berkeley, CivicRec
def berkeley():
    base = 'https://rec.berkeleyca.gov/CA/berkeley-ca/catalog'
    s = session()
    key = re.search(r'checkoutData&quot;:\{&quot;key&quot;:&quot;([0-9a-f]{32})', get(s, base)).group(1)
    tab = next(t['id'] for t in ajax(s, f'{base}/getTabs/{key}')['tabs'] if t['label'] == 'Tennis Court Reservation')
    parks = []
    for g in ajax(s, f'{base}/getItems/{key}/{tab}', {})['groups']:
        flt = base64.b64encode(f"search=&location%5B{g['id']}%5D=1".encode()).decode()
        fees, courts = {}, []
        for c in ajax(s, f"{base}/getLocationFacilities/{key}/{tab}/{g['id']}", {})['items']:
            rate = {r['id']: r for r in c['rates']}
            free = {}
            for day in DAYS:
                spans = []
                for h in ajax(s, f"{base}/getFacilityHours/{key}/{c['id']}/0/{day}")['hours']:
                    a, b = (dt.datetime.fromisoformat(h[k]) for k in ('startDtm', 'endDtm'))
                    spans.append([a.hour * 60 + a.minute, b.hour * 60 + b.minute])
                    r = rate[h['rateType']['id']]
                    if r['label'].startswith('Adult'):
                        fees.setdefault(r['residency_restriction'], set()).add(float(r['base_fee']))
                free[day] = join(spans)
            courts.append({'name': c['text'], 'free': free})
        parks.append({'city': 'Berkeley', 'name': g['name'], 'url': f'{base}?filter={urllib.parse.quote(flt)}',
                      'fee': [sorted(fees.get(k, [])) for k in ('local', 'non-local')], 'courts': courts})
    return parks


# ------------------------------------------------------------------ Oakland, PerfectMind
def oakland():
    base = 'https://cityofoakland.perfectmind.com/Contacts'
    ids = {'widgetId': 'ef709cfd-55bf-4afc-b375-1be4775ff667', 'calendarId': 'e4facb93-38df-44e3-8e2e-db4778408327'}
    token = lambda page: re.search(r'__RequestVerificationToken[^>]*value="([^"]+)"', page).group(1)
    s = session()
    page = get(s, f'{base}/BookMe4FacilityList/List?{urllib.parse.urlencode(ids)}&embed=False')
    found = ajax(s, f'{base}/BookMe4FacilityList/GetFacilities',
                 {**ids, 'page': 1, 'pageSize': 100, 'skip': 0, 'take': 100, '__RequestVerificationToken': token(page)})
    parks = {}
    for f in found['facilities']:
        if f['FacilityType'] != 'Tennis Court' or ' PB ' in f['Name']:   # PB marks pickleball courts
            continue
        url = f"{base}/BookMe4LandingPages/Facility?{urllib.parse.urlencode({'facilityId': f['ID'], **ids})}"
        page = get(s, url)
        service = json.JSONDecoder().raw_decode(page, page.index('services: [') + len('services: '))[0][0]
        hour = next(d for d in service['Durations'] if d['Duration'] == 60)
        free = {d: [] for d in DAYS}
        res = ajax(s, f'{base}/BookMe4LandingPages/FacilityAvailability', {
            'facilityId': f['ID'], 'date': f'{DAYS[0]}T00:00:00.000Z', 'daysCount': 7, 'duration': 60,
            'serviceId': service['ID'], 'durationIds[]': hour['DurationIDs'], '__RequestVerificationToken': token(page)})
        for day in res['availabilities']:
            date = dt.datetime.fromtimestamp(int(re.search(r'\d+', day['Date']).group()) / 1000, dt.timezone.utc).date().isoformat()
            if date in free:
                starts = [int(x['Time']['TotalMinutes']) for g in day['BookingGroups'] for x in g['AvailableSpots'] if not x['IsDisabled']]
                free[date] = join([a, a + 60] for a in starts)
        name, no = re.fullmatch(r'(.*?)(?: Tennis)?(?: Stadium)?(?: Tennis)? Court ?(?:# ?)?(\d*)', f['Name']).groups()
        fee = [sorted({p['Amount'] for p in hour['Prices'] if ('Non-Resident' in p['Name']) == non}) for non in (False, True)]
        park = parks.setdefault(name, {'city': 'Oakland', 'name': name, 'fee': fee, 'courts': []})
        park['courts'].append({'name': no and f'#{no}', 'url': url, 'free': free})
    return list(parks.values())


if __name__ == '__main__':
    with ThreadPoolExecutor(2) as pool:
        cities = [pool.submit(berkeley), pool.submit(oakland)]
        parks = [p for c in cities for p in c.result()]
    with open('data.json', 'w', encoding='utf-8') as f:
        json.dump({'checked': NOW.isoformat(timespec='minutes'), 'days': DAYS, 'parks': parks}, f, ensure_ascii=False, separators=(',', ':'))
    print(len(parks), 'parks', sum(len(p['courts']) for p in parks), 'courts', NOW.isoformat(timespec='minutes'))
