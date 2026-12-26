"""Study Lab: unified GameLab author, real Worker fixture, student mission and revocation."""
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
    if path.startswith('/games/') or path.startswith('/missions/') or path.startswith('/lessons/') or path.startswith('/studies/') or path=='/health':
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
        page.goto(origin+'/gamelab/professor/#studyLab');page.locator('#eduplayOrganization').wait_for(timeout=15000)
        assert not page.locator('#studyLab').is_visible()
        page.locator('#eduplayOrganization').select_option('other');assert not page.locator('#studyLab').is_visible()
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#studyLab').wait_for(state='visible');page.on('dialog',lambda d:d.accept())
        # Author source in the real quiz editor, then create a lesson to reuse its own quiz.
        page.locator('#newQuiz').click();page.locator('#quizTitle').fill('QA quiz de estudo');page.locator('#questions .prompt').first.fill('Qual comando altera a direção?')
        for i,t in enumerate(['Virar','Avançar','Parar','Apagar']):page.locator('#questions .option').nth(i).fill(t)
        page.locator('#questions').get_by_role('radio',name='Marcar alternativa A como correta').click();page.locator('#saveQuiz').click();page.locator('#quizList').get_by_text('QA quiz de estudo',exact=True).wait_for()
        page.locator('#ilExample').click();page.locator('#ilTitle').fill('QA aula de origem');page.locator('#ilSave').click();page.locator('#ilLibrary').get_by_text('QA aula de origem',exact=True).wait_for()
        page.locator('#slExample').click();page.locator('#slTitle').fill('Baralho QA de programação')
        page.locator('#slSources').get_by_label('Reutilizar quiz, aula ou questão').select_option(label='Quiz · QA quiz de estudo')
        page.locator('#slSources').get_by_label('Reutilizar quiz, aula ou questão').select_option(label='Aula · QA aula de origem')
        assert page.locator('#slRows .ml-editor-step').count()==6
        page.locator('#slSave').click();page.locator('#slLibrary').get_by_text('Baralho QA de programação',exact=True).wait_for()
        with page.expect_download() as exported:
            page.locator('#slLibrary').get_by_role('button',name='Pacote offline',exact=True).click()
        with open(exported.value.path(),encoding='utf-8') as f: package=json.load(f)
        assert package['format']=='anna-eduplay-offline-v1' and package['type']=='study' and len(package['content']['cards'])==6
        assert 'id' not in package['content'] and 'organizationId' not in package['content']

        page.locator('#slLibrary').get_by_role('button',name='Prévia do baralho').click();page.locator('#slPreviewBody').get_by_role('button',name='Revisar cartões de hoje').wait_for();page.locator('#slClosePreview').click()
        for width in [390,768,1024,1440,1600]:
            page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow {width}'
        page.locator('#slSync').click();page.get_by_text('Baralhos sincronizados; outros acervos preservados.',exact=True).wait_for(timeout=30000)
        assert page.locator('#slDays').input_value()=='90';page.locator('#slLibrary').get_by_role('button',name='Publicar baralho').click();page.locator('#slShare').wait_for(state='visible',timeout=30000)
        url=page.locator('#slShareLink').input_value();assert url.startswith(origin+'/study-lab/#p=')
        print('OK autoria, reaproveitamento, nuvem e publicação',flush=True)
        student=browser.new_context(viewport={'width':390,'height':900});student.route('**/*',fixture);s=student.new_page();s.goto(url)
        s.get_by_role('heading',name='Baralho QA de programação').wait_for(timeout=15000)
        s.get_by_role('button',name='Revisar cartões de hoje').click();s.get_by_role('heading',name='O que é um algoritmo?').wait_for()
        assert not s.get_by_text('Uma sequência de instruções para realizar uma tarefa.',exact=True).is_visible()
        s.get_by_role('button',name='Revelar resposta').click();s.get_by_role('button',name='Lembrei',exact=True).click()
        s.get_by_role('heading',name='Qual comando muda a direção do robô?').wait_for();s.get_by_role('button',name='A. Avançar',exact=True).click();s.get_by_text('Vamos revisar.',exact=True).wait_for();s.get_by_role('button',name='Registrar e avançar').click()
        s.get_by_role('heading',name='Por que devemos testar a sequência antes de usar?').wait_for();s.get_by_role('button',name='Revelar resposta').click();s.get_by_role('button',name='Lembrei',exact=True).click()
        s.get_by_role('heading',name='Qual comando altera a direção?').wait_for();s.get_by_role('button',name='A. Virar',exact=True).click();s.get_by_role('button',name='Registrar e avançar').click()
        s.get_by_role('heading',name='Qual comando muda a direção?').wait_for();s.get_by_role('button',name='A. Virar',exact=True).click();s.get_by_role('button',name='Registrar e avançar').click()
        s.get_by_role('heading',name='A ordem das instruções importa?').wait_for();s.get_by_role('button',name='A. Sim',exact=True).click();s.get_by_role('button',name='Registrar e avançar').click()
        s.get_by_role('heading',name='Sessão de revisão concluída!').wait_for();assert s.locator('.sl-stat').nth(0).get_by_text('1',exact=True).is_visible()
        s.reload();s.get_by_role('heading',name='Baralho QA de programação').wait_for();assert s.locator('.sl-stat').nth(0).get_by_text('1',exact=True).is_visible()
        s.get_by_role('button',name='Revisar cartões de hoje').click();s.get_by_role('heading',name='Qual comando muda a direção do robô?').wait_for();s.get_by_role('button',name='B. Virar',exact=True).click();s.get_by_role('button',name='Registrar e avançar').click()
        s.get_by_role('heading',name='Sessão de revisão concluída!').wait_for();assert s.locator('.sl-stat').nth(0).get_by_text('0',exact=True).is_visible()
        assert not s.get_by_role('button',name='Revisar cartões de hoje').is_enabled()
        # Review free does not advance schedule.
        s.get_by_role('button',name='Praticar todos (sem alterar agenda)').click();s.get_by_role('heading',name='O que é um algoritmo?').wait_for();s.get_by_role('button',name='Revelar resposta').click();s.get_by_role('button',name='Preciso revisar').click();s.get_by_role('heading',name='Qual comando muda a direção do robô?').wait_for();s.get_by_role('button',name='Voltar ao resumo').click();s.get_by_role('heading',name='Revisão de hoje em dia').wait_for();assert s.locator('.sl-stat').nth(0).get_by_text('0',exact=True).is_visible()
        for width in [390,768,1024,1440,1600]:
            s.set_viewport_size({'width':width,'height':900});assert s.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Player overflow {width}'
        page.locator('#slPublications summary').click();page.locator('#slListPublications').click();page.locator('#slPublicationsList').get_by_role('button',name='Revogar baralho').wait_for(timeout=30000);page.locator('#slPublicationsList').get_by_role('button',name='Revogar baralho').click();page.locator('#slPublicationsList').get_by_text('Revogado',exact=False).wait_for(timeout=30000)
        s.reload();s.get_by_text('Link expirado, revogado ou indisponível',exact=True).wait_for(timeout=15000)
        page.locator('#slLibrary').get_by_role('button',name='Arquivar baralho').click();page.locator('#slFilter').select_option('archived');page.locator('#slLibrary').get_by_text('Baralho QA de programação',exact=True).wait_for()
        page.locator('#slSync').click();page.get_by_text('Baralhos sincronizados; outros acervos preservados.',exact=True).wait_for(timeout=30000)
        assert page.locator('#quizList').get_by_text('QA quiz de estudo',exact=True).is_visible();assert page.locator('#ilLibrary').get_by_text('QA aula de origem',exact=True).is_visible()
        author.close();student.close();browser.close()
    print('OK: Study Lab, 6 cartões, revisão adaptativa, retomada, prática livre, quiz/aula reaproveitados, revogação e 5 resoluções.')
finally:server.terminate();server.wait(timeout=10);worker.terminate();worker.wait(timeout=10)
