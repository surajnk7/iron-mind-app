"""Debug aid: list every layout shift (and what moved) while a screen loads. python3 e2e/layout_shift.py /settings"""
import sys
from playwright.sync_api import sync_playwright
from helpers import BASE, seed, launch, mock_network
path = sys.argv[1] if len(sys.argv) > 1 else "/settings"
with sync_playwright() as p:
    b = launch(p)
    ctx = b.new_context(viewport={"width":412,"height":823}, device_scale_factor=2.6, service_workers="block"); pg = ctx.new_page(); mock_network(pg)
    pg.goto(BASE + "/settings/backup"); pg.evaluate("kv=>{localStorage.clear();for(const[k,v]of Object.entries(kv))localStorage.setItem(k,v)}", seed(12,{-i:4 for i in range(2,12)}|{0:1}))
    pg.add_init_script("""window.__ls=[]; new PerformanceObserver(l=>{for(const e of l.getEntries()) window.__ls.push({v:e.value,t:Math.round(e.startTime),s:e.sources.map(s=>({n:(s.node&&(s.node.nodeName+'.'+String(s.node.className).slice(0,50)+' '+(s.node.textContent||'').trim().slice(0,25))),p:[s.previousRect.y|0,s.previousRect.height|0],c:[s.currentRect.y|0,s.currentRect.height|0]}))})}).observe({type:'layout-shift',buffered:true});""")
    pg.goto(BASE + path); pg.wait_for_timeout(2500)
    for e in pg.evaluate("window.__ls"): print(e)
    b.close()
