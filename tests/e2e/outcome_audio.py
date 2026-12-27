"""Browser test: real decoded MP3 buffers, mapping, mute and volume."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv("CHROMIUM_EXECUTABLE") or None, args=["--no-sandbox"])
    page = b.new_page()
    page.add_init_script("""window.audioStarts=[]; window.audioStops=0;
    const start=AudioBufferSourceNode.prototype.start, stop=AudioBufferSourceNode.prototype.stop;
    const gains=new WeakMap(), connect=AudioBufferSourceNode.prototype.connect;
    AudioBufferSourceNode.prototype.connect=function(dest,...args){if(dest instanceof GainNode)gains.set(this,dest);return connect.call(this,dest,...args)};
    AudioBufferSourceNode.prototype.start=function(...a){window.audioStarts.push({duration:this.buffer?.duration,volume:gains.get(this)?.gain.value});return start.apply(this,a)};
    AudioBufferSourceNode.prototype.stop=function(...a){window.audioStops++;return stop.apply(this,a)};
    """)
    page.goto(os.getenv("AUDIO_TEST_URL","http://127.0.0.1:8813/raju-rani/royal/tests/audio-preview.html"))
    page.get_by_role("button",name="Prepare",exact=True).click()
    page.get_by_text("Prepared",exact=True).wait_for()
    for event, duration in [("Wrong",2.53),("Correct",2.38),("Win",1.10),("Donga",1.70)]:
        page.evaluate("window.audioStarts=[]")
        page.get_by_role("button",name=event,exact=True).click()
        page.wait_for_function("window.audioStarts.length>0")
        assert abs(page.evaluate("window.audioStarts[0].duration")-duration)<0.12, (event,page.evaluate("window.audioStarts"))
    page.get_by_role("button",name="Mute",exact=True).click()
    page.wait_for_function("window.audioStops>0")
    page.evaluate("window.audioStarts=[]")
    page.get_by_role("button",name="Wrong",exact=True).click()
    assert page.evaluate("window.audioStarts.length")==0
    page.get_by_role("button",name="Unmute",exact=True).click()
    page.get_by_role("button",name="Quarter volume",exact=True).click()
    page.get_by_role("button",name="Correct",exact=True).click()
    assert abs(page.evaluate("window.audioStarts.at(-1).volume")-.25)<.01
    print("PASS real MP3 decoding, outcome mapping, mute and volume")
    b.close()
