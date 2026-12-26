"""Stop Arena LAN interface with real isolated Node server, no external traffic."""
from playwright.sync_api import sync_playwright
import json, os, socket, subprocess, time, urllib.request
with socket.socket() as s:
    s.bind(('127.0.0.1',0));port=s.getsockname()[1]
base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','stop-arena/host/server.mjs'],env={**os.environ,'STOP_ARENA_PORT':str(port),'STOP_ARENA_BIND':'127.0.0.1'},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def api(data):
    request=urllib.request.Request(base+'/stop-arena/room',json.dumps(data).encode(),{'Content-Type':'application/json'})
    with urllib.request.urlopen(request,timeout=3500) as r:return json.load(r)
try:
    for _ in range(50):
        try:
            urllib.request.urlopen(base+'/stop-arena/status',timeout=.2);break
        except OSError:time.sleep(.1)
    host=api({'op':'create','name':'QA professor','team':'Sala QA','categories':['Animal','Cor','Objeto','Nome','Fruta','CEP'],'letters':['P'],'rounds':1,'duration':60,'mode':'educacional'})
    guest=api({'op':'join','code':host['room']['code'],'name':'QA aluno'})
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-sandbox'])
        for width in (390,768,1024,1440,1600):
            context=browser.new_context(viewport={'width':width,'height':920})
            context.route('**/*',lambda route:route.continue_() if route.request.url.startswith(base+'/') else route.abort())
            page=context.new_page()
            page.goto(base+'/online/?modo=local')
            page.wait_for_selector('#ownerName')
            assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth+1'), f'entry overflow {width}'
            session={'code':host['room']['code'],'token':host['token']}
            page.evaluate("(value)=>sessionStorage.setItem('anna.stoparena.lan.session',JSON.stringify(value))",session)
            page.reload()
            page.locator('#onlineRoom').wait_for(state='visible',timeout=10000)
            assert 'Sala QA' in page.locator('#onlineRoom').inner_text()
            assert '2/6 participantes' in page.locator('body').inner_text()
            assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth+1'), f'lobby overflow {width}'
            context.close()
        browser.close()
    print('OK: entrada e antessala LAN em cinco resoluções.')
finally:
    server.terminate();server.wait(timeout=10)
