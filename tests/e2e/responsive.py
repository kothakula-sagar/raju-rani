"""Responsive layout checks for landing and game phases (requires Playwright)."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None,args=['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required'])
 page=b.new_page(viewport={'width':360,'height':740},device_scale_factor=1, is_mobile=True, has_touch=True)
 errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
 for w in (320,360,412,768):
  page.set_viewport_size({'width':w,'height':740})
  page.goto(os.getenv('LANDING_URL', 'http://127.0.0.1:8812/raju-rani/'))
  page.wait_for_timeout(350)
  assert page.locator('h1').count()==1
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'landing overflow {w}'
  assert page.locator('img').evaluate_all('(imgs)=>imgs.every(i=>i.loading==="lazy" || i.complete && i.naturalWidth>0)')
  if w==360: page.screenshot(path='/tmp/rrm-landing-mobile.png',full_page=True)
  if w==768: page.screenshot(path='/tmp/rrm-landing-wide.png',full_page=True)
  for phase in ('announce','events','roundEnd','pick','mycard','guess'):
   for lang in ('en','te') if w==320 else ('en',):
    page.goto(f'{os.getenv("FIXTURE_URL", "http://127.0.0.1:8813/raju-rani/royal/tests/ui-preview.html")}?phase={phase}&n=7&lang={lang}')
    page.locator('.screen').wait_for()
    page.wait_for_timeout(400)
    issue=page.evaluate('''() => ({scroll:document.documentElement.scrollWidth, viewport:innerWidth, over:[...document.querySelectorAll('.big-card,.card-grid,.court,.frame,.score,.card,.banner')].map(e=>({class:e.className,r:e.getBoundingClientRect()})).filter(x=>x.r.right>innerWidth+1||x.r.left<-1).map(x=>x.class), cards:[...document.querySelectorAll('.big-card')].map(e=>Math.abs((e.getBoundingClientRect().left+e.getBoundingClientRect().right)/2-(e.parentElement.getBoundingClientRect().left+e.parentElement.getBoundingClientRect().right)/2))})''')
    assert issue['scroll'] <= issue['viewport']+1 and not issue['over'], (w,phase,lang,issue)
    assert all(c<2 for c in issue['cards']), (w,phase,issue)
    if phase in ('announce','events','roundEnd','pick') and w==360: page.screenshot(path=f'/tmp/rrm-{phase}.png',full_page=True)
    print(w,phase,lang,'PASS',flush=True)
 print('page errors',errs)
 assert not errs, errs
 b.close()
