from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("CHROMIUM_EXECUTABLE") or None,args=['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
 page=b.new_page(viewport={'width':320,'height':720},permissions=['microphone'])
 errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(os.getenv('COMMS_TEST_URL', 'http://127.0.0.1:8813/raju-rani/royal/tests/voice-preview.html'))
 page.get_by_role('button',name='Chat',exact=True).click()
 page.get_by_role('textbox',name='Type a message…').fill('Hello, friends!')
 page.get_by_role('button',name='Send',exact=True).click()
 assert page.get_by_text('Hello, friends!',exact=True).count()==1
 for w in (320,360,412,768):
  page.set_viewport_size({'width':w,'height':720})
  assert page.evaluate("Array.from(document.querySelectorAll('.comms-bar,.comms-drawer,.comms-compose')).every(e=>{let r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1})"),w
 page.get_by_role('button',name='Close',exact=True).click()
 page.evaluate("window.simulateMessage('Ready to play!')")
 page.locator('.comms-bar sup').wait_for()
 page.get_by_role('button',name='Chat',exact=False).click()
 assert page.get_by_text('Ready to play!',exact=True).count()==1
 page.get_by_role('button',name='Close',exact=True).click()
 page.get_by_role('button',name='Voice',exact=True).click()
 page.get_by_role('button',name='Join voice',exact=True).click()
 page.get_by_role('button',name='Leave call',exact=True).first.wait_for()
 assert page.get_by_role('button',name='Mic on',exact=True).get_attribute('aria-pressed')=='false'
 page.get_by_role('button',name='Speaker off',exact=True).click()
 assert page.get_by_role('button',name='Speaker on',exact=True).get_attribute('aria-pressed')=='false'
 page.get_by_role('button',name='Leave call',exact=True).first.click()
 page.get_by_role('button',name='Join voice',exact=True).wait_for()
 page.get_by_role('button',name='Close',exact=True).click()
 page.locator('#test-voice').click()
 page.wait_for_function("window.voiceTest?.negotiated()",timeout=20000)
 print('PASS WebRTC offer/answer negotiated (network/media connectivity not tested)',flush=True)
 page.evaluate("window.voiceTest.stop()")
 assert page.locator('audio').count()==0
 assert not errors,errors
 print('PASS chat send/receive, unread badge, join/hangup, speaker, mobile layout and audio cleanup',flush=True)
 b.close()
