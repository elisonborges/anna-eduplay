"""Real service worker: static pack only; no Portal network or private cache."""
from playwright.sync_api import sync_playwright
import json, socket, subprocess, time
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    time.sleep(.3)
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-sandbox'])
        context=browser.new_context(viewport={'width':390,'height':900},service_workers='allow')
        page=context.new_page();page.on('dialog',lambda d:d.accept());page.goto(origin+'/offline/')
        page.get_by_role('heading',name='Prática offline · Full / Lite').wait_for()
        page.locator('#eduplay-display-settings summary').click()
        page.get_by_label('Modo de exibição').select_option('lite');page.get_by_label('Tamanho do texto').select_option('larger');page.get_by_label('Alto contraste').check()
        assert page.evaluate("document.documentElement.dataset.eduplayMode")=='lite'
        assert page.evaluate("document.documentElement.dataset.eduplayMotion")=='reduce'
        assert page.evaluate("document.documentElement.dataset.eduplayContrast")=='high'
        for width in [320,390,768,1024,1440,1600]:
            page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow {width}'
        page.get_by_role('button',name='Preparar uso offline').click();page.get_by_text('Pronto para uso offline',exact=False).wait_for(timeout=30000)
        cached=page.evaluate("""async()=>{const keys=await caches.keys();const c=await caches.open(keys.find(x=>x.startsWith('anna-eduplay-offline-public-')));return (await c.keys()).map(r=>r.url)}""")
        assert len(cached)==25;assert not any('/gamelab/' in u or 'cloud.mjs' in u or 'portal-access' in u for u in cached)
        context.set_offline(True);page.reload();page.get_by_text('Pronto para uso offline',exact=False).wait_for(timeout=15000);assert page.get_by_text('Sem conexão',exact=True).is_visible()
        assert page.evaluate("document.documentElement.dataset.eduplayMode")=='lite'
        # Quiz via keyboard, no timed or personal assessment.
        page.locator('#offlineDemo').select_option('quiz');page.locator('#offlineStart').click();page.get_by_role('heading',name='Qual comando muda a direção?').wait_for()
        page.get_by_role('button',name='B. Virar',exact=True).press('Enter');page.get_by_role('button',name='Próxima questão').press('Enter')
        page.get_by_role('button',name='A. Sim',exact=True).press('Enter');page.get_by_role('button',name='Próxima questão').press('Enter')
        page.get_by_role('heading',name='Prática concluída!').wait_for();page.get_by_text('Você acertou 2 de 2 questões.',exact=False).wait_for()
        page.locator('#offlineClose').click()
        # Native demos for existing nuclei, all while offline.
        for kind,heading in [('game','Comandos do robô'),('mission','Missão: robô entregador'),('lesson','Como o robô segue instruções'),('study','Comandos e algoritmos')]:
            page.locator('#offlineDemo').select_option(kind);page.locator('#offlineStart').click();page.locator('#offlinePlayer').get_by_role('heading',name=heading,exact=True).wait_for(timeout=10000);page.locator('#offlineClose').click()
        # Content-only import; optional study progress persists without the content or identity.
        data={'format':'anna-eduplay-offline-v1','type':'study','content':{'format':'anna-eduplay-study-v1','title':'QA offline','objective':'Revisar','subject':'Ciências','grade':'2º ano','cards':[{'type':'flash','prompt':'Pergunta','answer':'Resposta','explanation':''}],'userId':'must-not-store'}}
        page.locator('#offlineRemember').check();page.locator('#offlineFile').set_input_files({'name':'qa.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
        page.get_by_role('heading',name='QA offline').wait_for();page.get_by_role('button',name='Revisar cartões de hoje').click()
        page.get_by_role('button',name='Revelar resposta').press('Enter');page.get_by_role('button',name='Lembrei',exact=True).press('Enter')
        page.get_by_role('heading',name='Sessão de revisão concluída!').wait_for()
        local=page.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('anna-eduplay-offline-progress-v1:')).map(k=>localStorage.getItem(k))")
        assert len(local)==1 and 'must-not-store' not in local[0] and 'Pergunta' not in local[0]
        page.reload();page.locator('#offlineRemember').check();page.locator('#offlineFile').set_input_files({'name':'qa.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
        page.get_by_role('heading',name='Revisão de hoje em dia').wait_for();assert not page.get_by_role('button',name='Revisar cartões de hoje').is_enabled()
        page.locator('#offlineClear').click();page.get_by_role('heading',name='Pronto para estudar?').wait_for()
        # No cache of private online pages/API.
        assert page.evaluate("""async()=>{try{await fetch('/gamelab/professor/');return false}catch{return true}}""")
        context.set_offline(False);page.locator('#offlineRemove').click();page.get_by_text('Pacote removido.',exact=False).wait_for()
        assert page.evaluate("async()=>!(await caches.keys()).some(k=>k.startsWith('anna-eduplay-offline-public-'))")
        print('OK pacote estático offline, 25 arquivos, 5 núcleos, teclado, 6 resoluções, acessibilidade e progresso opt-in; nenhum login/acervo/API cacheado.')
        context.close();browser.close()
finally:server.terminate();server.wait(timeout=10)
