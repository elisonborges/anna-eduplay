"""GameLab -> explicit portable copy -> student play, with only fictitious Portal identity."""
from playwright.sync_api import sync_playwright
import json,time,socket,subprocess,base64
from urllib.parse import urlparse
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
uid='fixture-master';jwt='h.'+base64.urlsafe_b64encode(json.dumps({'sub':uid,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')+'.s'
ctx={'authenticated':True,'user_id':uid,'master':True,'scope':'eduplay-context-v1','institutions':[{'id':'anna','name':'AnnA One','role':'master'},{'id':'other','name':'Outra organização','role':'master'}]}
def fixture(route):
    u=route.request.url;path=urlparse(u).path
    if u.startswith(origin+'/'):return route.continue_()
    headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
    if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
    if u.startswith('https://esm.sh/@neondatabase/auth'):
        session={'data':{'user':{'id':uid,'email':'fixture@example.test'},'session':{'access_token':jwt}}}
        return route.fulfill(status=200,content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body='export function createAuthClient(){return {getSession:async()=>('+json.dumps(session)+')}}')
    if path=='/v1/eduplay/context':return route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps(ctx))
    return route.abort()
def offline(route):return route.continue_() if route.request.url.startswith(origin+'/') else route.abort()
def play_association(page,count=3):
    for i in range(count):
        page.locator(f'[data-ig-action="left:{i}"]').click()
        page.locator(f'[data-ig-action="right:{i}"]').click()
    page.get_by_text('Atividade concluída!',exact=False).wait_for()
try:
    time.sleep(.3)
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-sandbox'])
        author=browser.new_context(viewport={'width':390,'height':900});author.route('**/*',fixture);page=author.new_page()
        page.goto(origin+'/gamelab/professor/#interactiveGames')
        page.locator('#eduplayOrganization').wait_for(timeout=15000)
        page.locator('#eduplayOrganization').select_option('anna')
        page.locator('#interactiveGames').wait_for(state='visible')
        assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'), 'GameLab overflow em 390'
        page.locator('#igExample').click()
        page.locator('#igPreview').click()
        play_association(page)
        page.locator('#igSave').click()
        page.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).wait_for(timeout=15000)
        page.on('dialog',lambda d:d.accept())
        page.locator('#igLibrary').get_by_role('button',name='Gerar link de teste').click()
        page.locator('#igShare').wait_for(state='visible')
        url=page.locator('#igShareLink').input_value();assert url.startswith(origin+'/interactive-games/#j=')
        # No Portal cookies, no localStorage or network service shared with the author.
        student=browser.new_context(viewport={'width':390,'height':900});student.route('**/*',offline);s=student.new_page();s.goto(url)
        s.get_by_role('heading',name='Comandos do robô').wait_for(timeout=10000)
        s.get_by_role('link',name='Ir para o conteúdo').focus();s.keyboard.press('Enter')
        assert s.url==url and s.get_by_role('heading',name='Comandos do robô').is_visible(), 'Atalho de acessibilidade não pode eliminar o link compartilhado'
        play_association(s);s.get_by_role('button',name='Refazer atividade').click()
        assert '0 / 3' in s.locator('.ig-progress').inner_text()
        student.close()
        # Same origin, different authorized organization cannot see the institutional authoring panel.
        page.locator('#eduplayOrganization').select_option('other');assert not page.locator('#interactiveGames').is_visible()
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).wait_for()
        page.locator('#igLibrary').get_by_role('button',name='Arquivar',exact=True).click()
        page.locator('#igFilter').select_option('archived');page.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).wait_for()
        page.locator('#igLibrary').get_by_role('button',name='Reativar').click()
        page.locator('#igFilter').select_option('active');page.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).wait_for()
        author.close()
        for width in [390,768,1024,1440,1600]:
            c=browser.new_context(viewport={'width':width,'height':920});c.route('**/*',offline);g=c.new_page();g.goto(url);g.get_by_role('heading',name='Comandos do robô').wait_for()
            assert g.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth+1'),f'Player overflow {width}'
            c.close()
        # Other formats tested through real DOM controls on a clean browser.
        for typ,entries in [
            ('memory',[{'left':'A','right':'↑'},{'left':'B','right':'←'}]),
            ('classification',[{'left':'Gato','right':'Animais'},{'left':'Mesa','right':'Objetos'},{'left':'Cão','right':'Animais'}])]:
            game={'format':'anna-eduplay-interactive-v1','type':typ,'title':'Teste '+typ,'instructions':'Associe os itens.','entries':entries}
            link=origin+'/interactive-games/#j='+base64.urlsafe_b64encode(json.dumps(game,ensure_ascii=False).encode()).decode().rstrip('=')
            c=browser.new_context(viewport={'width':390,'height':900});c.route('**/*',offline);g=c.new_page();g.goto(link)
            if typ=='memory':
                for i in range(2):
                    g.locator(f'[data-ig-action="card:{i}-l"]').click();g.locator(f'[data-ig-action="card:{i}-r"]').click()
            else:
                for i,j in [(0,0),(1,1),(2,0)]:
                    g.locator(f'[data-ig-action="left:{i}"]').click();g.locator(f'[data-ig-action="group:{j}"]').click()
            g.get_by_text('Atividade concluída!',exact=False).wait_for();c.close()
        browser.close()
    print('OK: autoria, prévia, cópia portátil em sessão independente, completa/refaz, arquivo/reativação, isolamento e três formatos; 5 resoluções.')
finally:server.terminate();server.wait(timeout=10)
