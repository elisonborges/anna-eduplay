"""Authoring assistant in Chrome, mocked AI and Portal, native editors and explicit human review."""
from playwright.sync_api import sync_playwright
import json,time,socket,subprocess,base64
from urllib.parse import urlparse
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
uid='qa-ai';jwt='h.'+base64.urlsafe_b64encode(json.dumps({'sub':uid,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')+'.s'
context={'authenticated':True,'user_id':uid,'master':True,'scope':'eduplay-context-v1','institutions':[{'id':'anna','name':'AnnA One','role':'master'},{'id':'other','name':'Outra organização','role':'master'}]}
quiz={'title':'Comandos QA','questions':[{'prompt':'Qual comando muda a direção?','options':['Virar','Parar','Ler','Dormir'],'correct':0},{'prompt':'Qual comando interrompe o movimento?','options':['Virar','Parar','Ler','Dormir'],'correct':1}]}
game={'title':'Jogo QA','instructions':'Associe os comandos.','entries':[{'left':'Avançar','right':'Seta'},{'left':'Parar','right':'Quadrado'}]}
mission={'title':'Missão QA','objective':'Planejar','steps':[{'title':'Desenhar','instructions':'Desenhe a proposta.','items':['Desenho']},{'title':'Conferir','instructions':'Revise sua proposta.','items':['Revisão']}]}
lesson={'title':'Aula QA','objective':'Explicar','steps':[{'title':'Explicação','instructions':'Algoritmo é sequência de passos.','example':'Receita'},{'title':'Exemplo','instructions':'Ordene etapas.','example':'Mochila'}]}
study={'title':'Baralho QA','objective':'Revisar','cards':[{'prompt':'Comando?','answer':'Instrução','explanation':'Ação'},{'prompt':'Algoritmo?','answer':'Sequência','explanation':'Passos'}]}
calls=[];failure={'yes':False}
def fixture(route):
    u=route.request.url;path=urlparse(u).path
    if u.startswith(origin+'/'):return route.continue_()
    headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
    if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
    if u.startswith('https://esm.sh/@neondatabase/auth'):
        session={'data':{'user':{'id':uid,'email':'fixture@example.test'},'session':{'access_token':jwt}}}
        return route.fulfill(status=200,content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body='export function createAuthClient(){return {getSession:async()=>('+json.dumps(session)+')}}')
    if path=='/v1/eduplay/context':return route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps(context))
    if path=='/gamelab/ai/draft':
        data=route.request.post_data_json;calls.append(data)
        assert data['organizationId']=='anna' and data['consent'] is True
        assert set(data.keys())=={'organizationId','draft','consent'}
        assert route.request.headers.get('authorization')=='Bearer '+jwt
        if failure['yes']:return route.fulfill(status=429,headers=headers,content_type='application/json',body=json.dumps({'error':'Cota atingida'}))
        return route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps({'format':'anna-gamelab-ai-draft-v1','kind':'quiz','reviewRequired':True,'draft':quiz}))
    return route.abort()
try:
    time.sleep(.3)
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-sandbox'])
        author=browser.new_context(viewport={'width':390,'height':900});author.route('**/*',fixture);page=author.new_page()
        page.goto(origin+'/gamelab/professor/#studioAI');page.locator('#eduplayOrganization').wait_for(timeout=15000)
        assert page.locator('#studioAI').is_hidden();page.locator('#eduplayOrganization').select_option('anna');page.locator('#studioAI').wait_for(state='visible')
        nav=lambda panel:page.locator(f'#studioNavigator [data-workspace-target="{panel}"]')
        def brief(kind):
            page.locator('#aiKind').select_option(kind);page.locator('#aiCount').select_option('2');page.locator('#aiTopic').fill('Comandos do robô');page.locator('#aiSubject').fill('Maker');page.locator('#aiGrade').fill('2º ano')
        brief('quiz');assert page.locator('#aiGenerate').is_disabled() and not calls
        page.locator('#aiConsent').check();page.locator('#aiGenerate').click()
        page.locator('#aiPreview').wait_for(state='visible',timeout=15000);assert len(calls)==1 and 'resposta sugerida' in page.locator('#aiPreview').inner_text()
        assert page.locator('#aiToEditor').is_disabled()
        page.locator('#aiReviewed').check();page.locator('#aiToEditor').click()
        page.locator('#editor').wait_for(state='visible');assert page.locator('#quizTitle').input_value()=='Comandos QA'
        assert page.evaluate("JSON.parse(localStorage.getItem('anna-eduplay-library-v2:qa-ai:anna')).quizzes.length")==0
        page.locator('#saveQuiz').click();page.locator('#quizList').get_by_text('Comandos QA',exact=True).wait_for()
        for kind,raw,prefix,panel in [('game',game,'ig','interactiveGames'),('mission',mission,'ml','missionLab'),('lesson',lesson,'il','interactiveLessons'),('study',study,'sl','studyLab')]:
            nav('studioAI').click();brief(kind)
            if not page.locator('#aiJSON').is_visible():page.locator('#aiJSONSection summary').click()
            page.locator('#aiJSON').fill(json.dumps(raw));page.locator('#aiValidate').click();page.locator('#aiPreview').wait_for(state='visible')
            assert page.locator('#aiToEditor').is_disabled()
            page.locator('#aiReviewed').check();page.locator('#aiToEditor').click()
            page.locator('#'+prefix+'Editor').wait_for(state='visible');assert page.locator('#'+prefix+'Title').input_value()==raw['title']
            assert page.locator('#'+prefix+'Library .ig-list-row').count()==0
            page.locator('#'+prefix+'Save').click();page.locator('#'+prefix+'Library').get_by_text(raw['title'],exact=True).wait_for()
        # Existing native draft is not overwritten; direct provider outage gives manual alternative.
        nav('gamelab').click();page.locator('#newQuiz').click();page.locator('#quizTitle').fill('Rascunho que deve ficar')
        nav('studioAI').click();brief('quiz')
        if not page.locator('#aiJSON').is_visible():page.locator('#aiJSONSection summary').click()
        page.locator('#aiJSON').fill(json.dumps(quiz));page.locator('#aiValidate').click();page.locator('#aiReviewed').check();page.locator('#aiToEditor').click()
        assert 'Há um rascunho' in page.locator('#aiNotice').inner_text()
        nav('gamelab').click();assert page.locator('#quizTitle').input_value()=='Rascunho que deve ficar'
        nav('studioAI').click();brief('quiz');failure['yes']=True;page.locator('#aiConsent').check();page.locator('#aiGenerate').click()
        page.wait_for_function('document.querySelector("#aiNotice").textContent.includes("Cota atingida")')
        assert len(calls)==2;assert page.locator('#aiToEditor').is_disabled()
        page.locator('#aiCopyPrompt').click();assert 'exatamente 2 itens' in page.locator('#aiPrompt').input_value()
        for width in [320,390,768,1024,1440,1600]:
            page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow IA {width}'
        page.locator('#eduplayOrganization').select_option('other');assert page.locator('#studioAI').is_hidden() and nav('studioAI').is_hidden()
        assert page.locator('#aiJSON').input_value()=='' and page.locator('#aiPreview').inner_text()==''
        print('OK IA chamada explícita, 5 formatos no editor, revisão, rascunho preservado, falha 429 sem retry, instrução manual, 6 resoluções, escopo privado.')
        author.close();browser.close()
finally:server.terminate();server.wait(timeout=10)
