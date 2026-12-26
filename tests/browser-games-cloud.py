"""Cloud sync and revocable links through the actual Worker with isolated simulated Portal."""
from playwright.sync_api import sync_playwright
import json,time,socket,subprocess,base64,urllib.request,urllib.error
from urllib.parse import urlparse
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
worker=subprocess.Popen(['node','tests/games-cloud-fixture.mjs'],stdout=subprocess.PIPE,text=True)
worker_port=int(worker.stdout.readline())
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
    if path.startswith('/games/') or path=='/health':
        req=urllib.request.Request(f'http://127.0.0.1:{worker_port}'+path,data=route.request.post_data_buffer,headers={'Content-Type':'application/json',**({'Authorization':route.request.all_headers()['authorization']} if 'authorization' in route.request.all_headers() else {})},method=route.request.method)
        try:
            with urllib.request.urlopen(req,timeout=15) as out:return route.fulfill(status=out.status,headers=headers,content_type='application/json',body=out.read())
        except urllib.error.HTTPError as out:return route.fulfill(status=out.code,headers=headers,content_type='application/json',body=out.read())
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
        browser=p.chromium.launch(args=['--no-sandbox'],**({'executable_path': '/usr/bin/chromium'} if __import__('os').environ.get('EDUPLAY_SYSTEM_CHROMIUM') else {}))
        def author_page():
            c=browser.new_context(viewport={'width':390,'height':900});c.route('**/*',fixture);page=c.new_page()
            page.goto(origin+'/gamelab/professor/#interactiveGames');page.locator('#eduplayOrganization').wait_for(timeout=15000)
            page.locator('#eduplayOrganization').select_option('anna');page.locator('#interactiveGames').wait_for(state='visible')
            page.on('dialog',lambda d:d.accept())
            return c,page
        a,page=author_page()
        page.locator('#igExample').click();page.locator('#igSave').click()
        page.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).wait_for()
        page.locator('#igSync').click();page.get_by_text('Jogos sincronizados',exact=False).wait_for(timeout=30000)
        b,other=author_page()
        other.locator('#igLibrary').get_by_text('Nenhuma atividade',exact=False).wait_for()
        other.locator('#igSync').click();other.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).wait_for(timeout=30000)
        other.locator('#igLibrary').get_by_role('button',name='Publicar link').click()
        other.locator('#igShare').wait_for(state='visible',timeout=30000)
        url=other.locator('#igShareLink').input_value();assert url.startswith(origin+'/interactive-games/#p=')
        # An independent guest plays the snapshot; no Portal session.
        student=browser.new_context(viewport={'width':390,'height':900});student.route('**/*',fixture);s=student.new_page();s.goto(url)
        s.get_by_role('heading',name='Comandos do robô').wait_for(timeout=15000);play_association(s)
        other.locator('#igPublications summary').click();other.locator('#igListPublications').click();other.locator('#igPublicationList').get_by_role('button',name='Revogar link').wait_for(timeout=30000)
        other.locator('#igPublicationList').get_by_role('button',name='Revogar link').click()
        other.locator('#igPublicationList').get_by_text('Revogado',exact=False).wait_for(timeout=30000)
        s.get_by_role('button',name='Refazer atividade').click();s.get_by_text('Link expirado, revogado ou indisponível',exact=True).wait_for(timeout=15000)
        s.reload();s.get_by_text('Link expirado, revogado ou indisponível',exact=True).wait_for(timeout=15000)
        other.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).wait_for()
        for width in [390,768,1024,1440,1600]:
            other.set_viewport_size({'width':width,'height':900})
            assert other.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'GameLab overflow {width}'
        b.close();a.close();student.close();browser.close()
    print('OK: dois dispositivos, sincronização real Worker simulado, publicação, aluno 3/3, revogação, bloqueio ao refazer/reabrir, 5 resoluções.')
finally:
    server.terminate();server.wait(timeout=10);worker.terminate();worker.wait(timeout=10)
