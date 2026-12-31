# Tennis courts near Berkeley

Pick a day and the hours you want to play, and see every public court that is free. Like a box plot, the line is when a park has a free court, the box is the hours you picked, and the number in it is how many courts are free the whole time. Dragging across the chart picks other hours. Parks are listed from the nearest to downtown Berkeley, with the price for Berkeley residents.

- `fetch.py` reads the free hours from the public booking pages of Berkeley (CivicRec) and Oakland (PerfectMind) without signing in, and writes `data.json`. It uses only the Python standard library.
- `index.html` and `tennis.js` draw the page. There is no build step.
- `.github/workflows/update.yml` repeats this every 30 minutes during the day and publishes the page.

Albany's booking site turns automated readers away, so the page only links to its courts.

```bash
python fetch.py
python -m http.server 8000
```

© 2026 [Wenrui Xu](https://wenruixu.com). Design and code under [CC BY-NC 4.0](LICENSE): borrow from them for noncommercial use, and say where they come from.
