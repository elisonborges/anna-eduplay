"""Interactive Lessons: unified GameLab author, real Worker fixture, student mission and revocation."""
from playwright.sync_api import sync_playwright
import json,time,socket,subprocess,base64,urllib.request,urllib.error
from urllib.parse import urlparse
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
worker=subprocess.Popen(['node','tests/mission-fixture.mjs'],stdout=subprocess.PIPE,text=True)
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
    if path.startswith('/games/') or path.startswith('/missions/') or path.startswith('/lessons/') or path=='/health':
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
        browser=p.chromium.launch(args=['--no-sandbox'])
        author=browser.new_context(viewport={'width':390,'height':900},accept_downloads=True);author.route('**/*',fixture);page=author.new_page()
        page.goto(origin+'/gamelab/professor/#interactiveLessons');page.locator('#eduplayOrganization').wait_for(timeout=15000)
        assert not page.locator('#interactiveLessons').is_visible()
        page.locator('#eduplayOrganization').select_option('other');assert not page.locator('#interactiveLessons').is_visible()
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#interactiveLessons').wait_for(state='visible');page.on('dialog',lambda d:d.accept())
        # Create one genuine quiz and reusable game in the pre-existing editors.
        page.locator('#newQuiz').click();page.locator('#quizTitle').fill('QA quiz de aula');page.locator('#questions .prompt').first.fill('Qual comando altera a direção?')
        for i,t in enumerate(['Virar','Avançar','Parar','Apagar']):page.locator('#questions .option').nth(i).fill(t)
        page.locator('#questions').get_by_role('radio',name='Marcar alternativa A como correta').click();page.locator('#saveQuiz').click();page.locator('#quizList').get_by_text('QA quiz de aula',exact=True).wait_for()
        page.locator('#igExample').click();page.locator('#igSave').click();page.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).wait_for()
        page.locator('#ilExample').click();page.locator('#ilTitle').fill('Aula QA de robótica')
        page.locator('#ilRows .ml-editor-step').nth(2).get_by_label('Reutilizar quiz (1–10 perguntas)').select_option(label='QA quiz de aula')
        page.locator('#ilAdd').click();last=page.locator('#ilRows .ml-editor-step').nth(3);last.get_by_label('Tipo de página').select_option('game')
        last.get_by_label('Título da página').fill('Associação de comandos');last.get_by_label('Conteúdo / instruções').fill('Associe todos os comandos.');last.get_by_label('Reutilizar jogo').select_option(label='Comandos do robô')
        page.locator('#ilSave').click();page.locator('#ilLibrary').get_by_text('Aula QA de robótica',exact=True).wait_for()
        page.locator('#ilLibrary').get_by_role('button',name='Prévia da aula').click();page.locator('#ilPreview').wait_for(state='visible');assert page.locator('#ilPreviewBody').get_by_role('button',name='Próxima página').is_enabled()
        page.locator('#ilClosePreview').click();page.locator('#ilLibrary').get_by_role('button',name='Apresentar',exact=True).click();page.locator('#ilPreviewBody').get_by_role('button',name='4. Associação de comandos').click();page.locator('#ilPreviewBody').get_by_role('heading',name='Associação de comandos').wait_for();page.locator('#ilClosePreview').click()
        for width in [390,768,1024,1440,1600]:
            page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow {width}'
        page.locator('#ilSync').click();page.get_by_text('Aulas sincronizadas; outros acervos preservados.',exact=True).wait_for(timeout=30000)
        page.locator('#ilLibrary').get_by_role('button',name='Publicar aula').click();page.locator('#ilShare').wait_for(state='visible',timeout=30000)
        url=page.locator('#ilShareLink').input_value();assert url.startswith(origin+'/interactive-lessons/#p=')
        print('OK autoria, acervo e publicação',flush=True)
        # Independent anonymous student, no Portal credentials requested.
        student=browser.new_context(viewport={'width':390,'height':900});student.route('**/*',fixture);s=student.new_page();s.goto(url)
        s.get_by_role('heading',name='Aula QA de robótica').wait_for(timeout=15000)
        assert not s.get_by_role('button',name='3. Confira o que aprendeu').is_enabled()
        s.get_by_role('button',name='Próxima página').click();s.get_by_role('heading',name='Pense e converse').wait_for()
        assert not s.get_by_role('button',name='Próxima página').is_enabled()
        s.get_by_role('checkbox',name='Refleti sobre a questão').check();s.get_by_role('button',name='Próxima página').click();s.get_by_role('heading',name='Confira o que aprendeu').wait_for()
        s.get_by_role('button',name='Página anterior').click();s.get_by_role('heading',name='Pense e converse').wait_for()
        s.reload();s.get_by_role('heading',name='Pense e converse').wait_for(timeout=15000);assert s.get_by_role('button',name='Próxima página').is_enabled()
        s.get_by_role('button',name='Próxima página').click();s.get_by_role('heading',name='Confira o que aprendeu').wait_for()
        s.get_by_role('button',name='B. Avançar',exact=True).click();s.get_by_text('Ainda não. Reflita e tente novamente.',exact=True).wait_for()
        s.get_by_role('button',name='A. Virar',exact=True).click();s.get_by_role('button',name='Próxima página').click();s.get_by_role('heading',name='Associação de comandos').wait_for()
        play_association(s);s.get_by_role('button',name='Concluir aula',exact=True).click();s.get_by_role('heading',name='Aula concluída!').wait_for()
        s.get_by_role('button',name='Revisar aula',exact=True).click();s.get_by_role('heading',name='Uma sequência de comandos').wait_for();assert s.get_by_text('4 / 4 páginas estudadas').is_visible()
        for width in [390,768,1024,1440,1600]:
            s.set_viewport_size({'width':width,'height':900});assert s.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Player overflow {width}'
        print('OK explicação, reflexão, revisão, retomada, quiz e jogo',flush=True)
        page.locator('#ilPublications summary').click();page.locator('#ilListPublications').click();page.locator('#ilPublicationsList').get_by_role('button',name='Revogar aula').wait_for(timeout=30000)
        page.locator('#ilPublicationsList').get_by_role('button',name='Revogar aula').click();page.locator('#ilPublicationsList').get_by_text('Revogado',exact=False).wait_for(timeout=30000)
        s.reload();s.get_by_text('Link expirado, revogado ou indisponível',exact=True).wait_for(timeout=15000)
        page.locator('#ilLibrary').get_by_role('button',name='Arquivar aula').click();page.locator('#ilFilter').select_option('archived');page.locator('#ilLibrary').get_by_text('Aula QA de robótica',exact=True).wait_for()
        page.locator('#ilSync').click();page.get_by_text('Aulas sincronizadas; outros acervos preservados.',exact=True).wait_for(timeout=30000)
        assert page.locator('#quizList').get_by_text('QA quiz de aula',exact=True).is_visible();assert page.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).is_visible()
        author.close();student.close();browser.close()
    print('OK: Interactive Lessons completo, 4 páginas, quiz/jogo reaproveitados, apresentação, revisão, progresso local, revogação, arquivos preservados e 5 resoluções.')
finally:server.terminate();server.wait(timeout=10);worker.terminate();worker.wait(timeout=10)
