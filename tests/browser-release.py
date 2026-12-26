"""Release navigation: real Chromium, public pages, no institutional data."""
from playwright.sync_api import sync_playwright
import socket, subprocess, time
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    time.sleep(.5)
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-sandbox'])
        context=browser.new_context()
        context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
        page=context.new_page()
        for path in ['/','/gamelab/','/quiz-arena/']:
            response=page.goto(origin+path)
            assert response.ok,path
            assert page.locator('h1').first.is_visible(),path
            for width in [320,390,768,1024,1440,1600]:
                page.set_viewport_size({'width':width,'height':900})
                assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow {path} {width}'
        page.goto(origin+'/')
        for path in ['gamelab/','quiz-arena/','live/','jogar/','stop-arena/','stop-arena/online/','stop-arena/lan/','interactive-games/','gamelab/professor/#cardScan','mission-lab/','interactive-lessons/','study-lab/','offline/']:
            link=page.locator(f'a[href="{path}"]').first
            assert link.is_visible(), path
            response=page.goto(origin+'/'+path)
            assert response.ok,path
            if path=='gamelab/professor/#cardScan':
                assert page.locator('#gamelab').is_hidden()
                assert page.locator('#cardScan').is_hidden()
            page.goto(origin+'/')
        browser.close()
        print('OK 13 atalhos reais, 18 combinações página/resolução e bloqueio CardScan sem sessão.')
finally:
    server.terminate();server.wait(timeout=10)
