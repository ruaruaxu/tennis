# Tennis courts near Berkeley

Pick a day and a time, or drag across the chart, and see every public court that is free. Each blue line is one court. Parks are listed from the nearest to downtown Berkeley, with the price for Berkeley residents.

- `fetch.py` reads the free hours from the public booking pages of Berkeley (CivicRec) and Oakland (PerfectMind) without signing in, and writes `data.json`. It uses only the Python standard library.
- `index.html` and `tennis.js` draw the page. There is no build step.
- `.github/workflows/update.yml` repeats this every 15 minutes during the day and publishes the page.

Albany's booking site turns automated readers away, so its courts are listed without free hours.

```bash
python fetch.py
python -m http.server 8000
```

© Wenrui Xu
