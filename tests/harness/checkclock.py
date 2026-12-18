#!/usr/bin/env python3
"""Print what the test page thinks the time and time zone are, and whether the stub answers like PostgREST."""
import json, time
from cdp import Chrome, Page, TODAY
ch = Chrome()
try:
    pg = Page(ch, 1280, 800, light=True)
    pg.go("admin", ""); st = pg.settle()
    print("python TODAY:", TODAY)
    print("page:", pg.js("JSON.stringify({ now: new Date().toString(), iso: new Date().toISOString(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, fn: Date().slice(0, 15), clock: window.__clock })"))
    print("h1:", st.get("h1"), "| problems:", pg.problems() or "none")
    print("stub:", pg.js("""(async () => { const { sb } = await import('./js/lib/data.js');
      const a = await sb.from('nope_table').select('*');
      const b = await sb.from('cadets').select('id,last_name').order('last_name', { ascending: false }).range(0, 2);
      const c = await sb.from('events').select('*', { count: 'exact' }).eq('kind', 'LLAB').limit(1);
      const d = await sb.from('det_settings').select('data').eq('detachment_id', 1).maybeSingle();
      return JSON.stringify({ missing: a.error, desc: b.data, llabs: c.count, one: c.data.length, settings: d.data }); })()"""))
finally:
    ch.close()
