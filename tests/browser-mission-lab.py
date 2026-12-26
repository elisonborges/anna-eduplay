"""Mission Lab: unified GameLab author, real Worker fixture, student mission and revocation."""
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
    if path.startswith('/games/') or path.startswith('/missions/') or path=='/health':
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
        page.goto(origin+'/gamelab/professor/#missionLab');page.locator('#eduplayOrganization').wait_for(timeout=15000)
        assert not page.locator('#missionLab').is_visible()
        page.locator('#eduplayOrganization').select_option('other');assert not page.locator('#missionLab').is_visible()
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#missionLab').wait_for(state='visible');page.on('dialog',lambda d:d.accept())
        # Create one genuine quiz and reusable game in the pre-existing editors.
        page.locator('#newQuiz').click();page.locator('#quizTitle').fill('QA quiz de missão');page.locator('#questions .prompt').first.fill('Qual comando altera a direção?')
        for i,t in enumerate(['Virar','Avançar','Parar','Apagar']):page.locator('#questions .option').nth(i).fill(t)
        page.locator('#questions').get_by_role('radio',name='Marcar alternativa A como correta').click();page.locator('#saveQuiz').click();page.locator('#quizList').get_by_text('QA quiz de missão',exact=True).wait_for()
        page.locator('#igExample').click();page.locator('#igSave').click();page.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).wait_for()
        page.locator('#mlExample').click();page.locator('#mlTitle').fill('Missão QA de robótica')
        page.locator('#mlRows .ml-editor-step').nth(2).get_by_label('Reutilizar quiz (1–10 perguntas)').select_option(label='QA quiz de missão')
        page.locator('#mlAdd').click();last=page.locator('#mlRows .ml-editor-step').nth(3);last.get_by_label('Tipo de etapa').select_option('game')
        last.get_by_label('Título da etapa').fill('Associação de comandos');last.get_by_label('Instruções da etapa').fill('Associe todos os comandos.');last.get_by_label('Reutilizar jogo').select_option(label='Comandos do robô')
        page.locator('#mlSave').click();page.locator('#mlLibrary').get_by_text('Missão QA de robótica',exact=True).wait_for()
        page.locator('#mlLibrary').get_by_role('button',name='Prévia da missão').click();page.locator('#mlPreview').wait_for(state='visible');assert not page.locator('#mlPreviewBody').get_by_role('button',name='Concluir etapa e avançar').is_enabled()
        page.locator('#mlClosePreview').click()
        for width in [390,768,1024,1440,1600]:
            page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow {width}'
        page.locator('#mlSync').click();page.get_by_text('Missões sincronizadas; outros acervos preservados.',exact=True).wait_for(timeout=30000)
        page.locator('#mlLibrary').get_by_role('button',name='Publicar missão').click();page.locator('#mlShare').wait_for(state='visible',timeout=30000)
        url=page.locator('#mlShareLink').input_value();assert url.startswith(origin+'/mission-lab/#p=')
        print('OK autoria, acervo e publicação',flush=True)
        # Independent anonymous student, no Portal credentials requested.
        student=browser.new_context(viewport={'width':390,'height':900});student.route('**/*',fixture);s=student.new_page();s.goto(url)
        s.get_by_role('heading',name='Missão QA de robótica').wait_for(timeout=15000)
        s.get_by_label('Modo de participação').select_option('team');assert not s.get_by_role('button',name='Concluir etapa e avançar').is_enabled()
        for checkbox in s.locator('.ml-task input').all():checkbox.check()
        s.get_by_role('button',name='Concluir etapa e avançar').click();s.get_by_role('heading',name='Programe o robô').wait_for()
        for cmd in ['Avançar','Avançar','Virar à direita','Avançar','Avançar']:s.get_by_role('button',name=cmd,exact=True).click()
        s.get_by_role('button',name='Executar programa').click();s.get_by_text('Destino alcançado!',exact=True).wait_for()
        s.get_by_role('button',name='Concluir etapa e avançar').click();s.get_by_role('heading',name='Verifique sua aprendizagem').wait_for()
        s.reload();s.get_by_role('heading',name='Verifique sua aprendizagem').wait_for(timeout=15000);assert s.get_by_label('Modo de participação').input_value()=='team'
        s.get_by_role('button',name='B. Avançar',exact=True).click();s.get_by_text('Ainda não. Reflita e tente novamente.',exact=True).wait_for()
        s.get_by_role('button',name='A. Virar',exact=True).click();s.get_by_role('button',name='Concluir etapa e avançar').click();s.get_by_role('heading',name='Associação de comandos').wait_for()
        play_association(s);s.get_by_role('button',name='Concluir missão',exact=True).click();s.get_by_role('heading',name='Missão concluída!').wait_for()
        print('OK checklist, robô, retomada, quiz e jogo',flush=True)
        page.locator('#mlPublications summary').click();page.locator('#mlListPublications').click();page.locator('#mlPublicationsList').get_by_role('button',name='Revogar missão').wait_for(timeout=30000)
        page.locator('#mlPublicationsList').get_by_role('button',name='Revogar missão').click();page.locator('#mlPublicationsList').get_by_text('Revogado',exact=False).wait_for(timeout=30000)
        s.reload();s.get_by_text('Link expirado, revogado ou indisponível',exact=True).wait_for(timeout=15000)
        page.locator('#mlLibrary').get_by_role('button',name='Arquivar missão').click();page.locator('#mlFilter').select_option('archived');page.locator('#mlLibrary').get_by_text('Missão QA de robótica',exact=True).wait_for()
        page.locator('#mlSync').click();page.get_by_text('Missões sincronizadas; outros acervos preservados.',exact=True).wait_for(timeout=30000)
        assert page.locator('#quizList').get_by_text('QA quiz de missão',exact=True).is_visible();assert page.locator('#igLibrary').get_by_text('Comandos do robô',exact=True).is_visible()
        author.close();student.close();browser.close()
    print('OK: Mission Lab completo, 4 etapas, quiz/jogo reaproveitados, robô, progresso local, equipe, revogação, arquivos preservados e 5 resoluções.')
finally:server.terminate();server.wait(timeout=10);worker.terminate();worker.wait(timeout=10)
