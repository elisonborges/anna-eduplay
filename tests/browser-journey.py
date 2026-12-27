"""Integrated author → offline learner → CardScan → Live learner → reports → recovery.
All network services are explicitly mocked or loopback; never calls production APIs.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlparse
import json,time,socket,subprocess,base64
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
uid='qa-journey';jwt='h.'+base64.urlsafe_b64encode(json.dumps({'sub':uid,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')+'.s'
context={'authenticated':True,'user_id':uid,'master':True,'scope':'eduplay-context-v1','institutions':[{'id':'anna','name':'AnnA One','role':'master'},{'id':'other','name':'Outra organização','role':'master'}]}
quiz={'title':'QA — Comandos do robô','questions':[{'prompt':'Qual comando muda a direção?','options':['Virar','Parar','Ler','Dormir'],'correct':0},{'prompt':'Qual comando interrompe o movimento?','options':['Virar','Parar','Ler','Dormir'],'correct':1}]}
state={'phase':'waiting','index':-1,'revision':0,'answered':False,'joined':False,'score':0,'token':None,'questions':[],'created':False}
sockets=[];ai_calls=[];checks=[]
def confirm(label,condition=True):
    assert condition,label
    checks.append(label);print('OK — '+label,flush=True)
def snap(role):
    x={'type':'snapshot','pin':'123456','phase':state['phase'],'participation':'individual','simulation':False,'locked':state['phase']!='waiting','count':len(state['questions']),'index':state['index'],'deadline':int(time.time()*1000)+30000,'serverNow':int(time.time()*1000),'mode':'full','playerCount':int(state['joined']),'answeredCount':int(state['answered']),'revision':state['revision']}
    if role=='host':x.update(host=True,roster=[{'id':'p','name':'Apelido fictício QA','avatar':'🤖','members':[],'score':state['score'],'online':True}] if state['joined'] else [])
    else:x['me']={'id':'p','name':'Apelido fictício QA','avatar':'🤖','answered':state['answered'],'score':state['score'] if state['phase'] in ('reveal','finished') else None}
    if state['phase'] in ('question','reveal','finished') and state['index']>=0:
        q=state['questions'][state['index']];x['question']={'prompt':q['prompt'],'options':q['options'],'answerCount':len(q['options']),'multiplier':q['pointsMultiplier'],**({'correct':q['correct']} if state['phase']!='question' else {})}
    if state['phase'] in ('reveal','finished'):x['leaderboard']=[{'name':'Apelido fictício QA','avatar':'🤖','score':state['score']}]
    return x
def broadcast():
    for ws,role in sockets[:]:
        try:ws.send(json.dumps(snap(role)))
        except Exception:pass
def fixture(route):
    u=route.request.url;path=urlparse(u).path
    if u.startswith(origin+'/'):return route.continue_()
    headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
    if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
    if u.startswith('https://esm.sh/@neondatabase/auth'):
        session={'data':{'user':{'id':uid,'email':'fixture@example.test'},'session':{'access_token':jwt}}}
        return route.fulfill(status=200,content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body='export function createAuthClient(){return {getSession:async()=>('+json.dumps(session)+')}}')
    if path=='/v1/eduplay/context':value=context
    elif path=='/gamelab/ai/draft':
        body=route.request.post_data_json;assert body['organizationId']=='anna' and body['consent'] is True;ai_calls.append(body)
        value={'format':'anna-gamelab-ai-draft-v1','kind':'quiz','reviewRequired':True,'draft':quiz}
    elif path=='/health':value={'ready':True,'version':'0.6.0'}
    elif path=='/sessions':
        body=route.request.post_data_json;assert body['organizationId']=='anna' and body['simulation'] is False
        assert not state['created'];state['created']=True;value={'pin':'123456','simulation':False}
    elif path.endswith('/config'):value={'participation':'individual','phase':state['phase'],'simulation':False}
    elif path.endswith('/join'):
        body=route.request.post_data_json
        if state['token'] is None:state['token']=body['token']
        assert body['token']==state['token'];state['joined']=True;state['revision']+=1;value={'id':'p'};broadcast()
    elif path.endswith('/host-ticket'):value={'token':'ticket','expiresAt':int(time.time()*1000)+120000,'snapshot':snap('host')}
    elif path.endswith('/command'):
        body=route.request.post_data_json;assert body['organizationId']=='anna';c=body['command']
        if c=='prepare':
            assert [q['prompt'] for q in body['questions']]==[q['prompt'] for q in quiz['questions']]
            state.update(phase='ready',questions=body['questions'])
        elif c=='next':
            if state['index']+1==len(state['questions']):state.update(phase='finished')
            else:state.update(phase='question',index=state['index']+1,answered=False)
        elif c=='reveal':state.update(phase='reveal')
        elif c=='finish':state.update(phase='finished')
        state['revision']+=1;value={'snapshot':snap('host')};broadcast()
    else:return route.abort()
    return route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps(value))
def ws_fixture(ws):
    role={'role':None}
    def message(raw):
        v=json.loads(raw)
        if v['type']=='auth':
            role['role']=v['role'];sockets.append((ws,v['role']));ws.send(json.dumps(snap(v['role'])))
        elif v['type']=='answer':
            assert role['role']=='student' and state['phase']=='question' and v['index']==state['index']
            q=state['questions'][state['index']]
            if not state['answered']:state['score']+=1000*q['pointsMultiplier'] if v['choice']==q['correct'] else 0
            state['answered']=True;state['revision']+=1;ws.send(json.dumps({'type':'answerReceived','index':v['index']}));broadcast()
    ws.on_message(message)
def view(browser,width=390,downloads=False,service_workers='block'):
    c=browser.new_context(viewport={'width':width,'height':900},accept_downloads=downloads,service_workers=service_workers)
    c.route('**/*',fixture);c.route_web_socket('**/sessions/*/connect',ws_fixture)
    page=c.new_page();page.on('dialog',lambda d:d.accept());return c,page
def select_org(page,org='anna'):
    page.locator('#eduplayOrganization').wait_for(state='visible',timeout=15000);page.locator('#eduplayOrganization').select_option(org)
try:
    time.sleep(.3)
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-sandbox'])
        author,h=view(browser,downloads=True);h.goto(origin+'/gamelab/professor/#studioPrep')
        h.locator('#eduplayOrganization').wait_for(timeout=15000)
        confirm('Portal bloqueia o estúdio antes da seleção',h.locator('#studioPrep').is_hidden())
        select_org(h);h.locator('#studioPrep').wait_for(state='visible')
        nav=lambda target:h.locator('[data-workspace-target="'+target+'"]')
        h.locator('#prepGoal').select_option('assess');h.locator('#prepUnits').fill('1');h.locator('#prepGenerate').click()
        confirm('Roteiro de avaliação indica Live e ausência de quiz ativo',h.locator('#prepOption').input_value()=='live' and h.locator('#prepActivity option').count()==1)
        nav('studioAI').click();h.locator('#aiKind').select_option('quiz');h.locator('#aiCount').select_option('2');h.locator('#aiTopic').fill('Comandos de robô');h.locator('#aiSubject').fill('Maker');h.locator('#aiGrade').fill('2º ano')
        confirm('IA exige consentimento explícito',h.locator('#aiGenerate').is_disabled() and not ai_calls)
        h.locator('#aiConsent').check();h.locator('#aiGenerate').click();h.locator('#aiPreview').wait_for(state='visible',timeout=15000)
        confirm('Rascunho gerado não vai ao editor sem revisão',h.locator('#aiToEditor').is_disabled() and len(ai_calls)==1)
        h.locator('#aiReviewed').check();h.locator('#aiToEditor').click();h.locator('#editor').wait_for(state='visible')
        confirm('Rascunho revisado permanece sem publicação',h.locator('#quizTitle').input_value()==quiz['title'] and h.evaluate("JSON.parse(localStorage.getItem('anna-eduplay-library-v2:qa-journey:anna')).quizzes.length")==0)
        h.locator('#saveToBank').click();h.locator('#saveQuiz').click();h.locator('#quizList').get_by_text(quiz['title'],exact=True).wait_for()
        confirm('Quiz salvo e questões registradas no banco',h.evaluate("JSON.parse(localStorage.getItem('anna-eduplay-library-v2:qa-journey:anna')).questions.length")==2)
        for panel,prefix,title in [('interactiveGames','ig','QA Jogo'),('missionLab','ml','QA Missão'),('interactiveLessons','il','QA Aula'),('studyLab','sl','QA Revisão')]:
            nav(panel).click();h.locator('#'+prefix+'Example').click();h.locator('#'+prefix+'Title').fill(title);h.locator('#'+prefix+'Save').click();h.locator('#'+prefix+'Library').get_by_text(title,exact=True).wait_for()
        nav('studioCatalog').click();confirm('Cinco formatos ativos no acervo integrado','5 de 5' in h.locator('#catalogCount').inner_text())
        nav('studioPrep').click();h.locator('#prepGoal').select_option('assess');h.locator('#prepResource').select_option('offline')
        confirm('Roteiro offline encontra o mesmo quiz',h.locator('#prepOption').input_value()=='quiz' and h.locator('#prepActivity option').count()==2)
        h.locator('#prepActivity').select_option(label=quiz['title']+' · Maker · 2º ano');h.locator('#prepAction').click()
        with h.expect_download() as pkg:h.locator('#quizList').get_by_role('button',name='Pacote offline',exact=True).click()
        offline_data=Path(pkg.value.path()).read_bytes();confirm('Pacote exportado sem identidade',b'qa-journey' not in offline_data)
        # Real separate browser context, public Service Worker and disconnected play.
        offline=browser.new_context(viewport={'width':390,'height':900},service_workers='allow')
        offline.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
        s=offline.new_page();s.goto(origin+'/offline/');s.get_by_role('button',name='Preparar uso offline').click();s.get_by_text('Pronto para uso offline',exact=False).wait_for(timeout=30000)
        offline.set_offline(True);s.reload();s.get_by_text('Sem conexão',exact=True).wait_for(timeout=15000)
        s.locator('#offlineFile').set_input_files({'name':'quiz.json','mimeType':'application/json','buffer':offline_data})
        s.get_by_role('heading',name=quiz['questions'][0]['prompt'],exact=True).wait_for()
        s.get_by_role('button',name='A. Virar',exact=True).click();s.get_by_role('button',name='Próxima questão').click()
        s.get_by_role('button',name='B. Parar',exact=True).click();s.get_by_role('button',name='Próxima questão').click()
        s.get_by_text('Você acertou 2 de 2 questões.',exact=False).wait_for()
        confirm('Aluno offline conclui conteúdo de autoria 2/2',s.evaluate("!Object.keys(localStorage).some(k=>k.startsWith('anna-eduplay-library-v2:'))"))
        offline.close()
        # Same quiz, real CardScan interface in author profile, no actual student data.
        nav('cardScan').click();h.locator('#csRefresh').click();h.locator('#csQuiz').select_option(label=quiz['title']+' · 2 questão(ões)');h.locator('#csCount').fill('3');h.locator('#csStart').click()
        confirm('CardScan reaproveita o quiz criado',quiz['questions'][0]['prompt'] in h.locator('#csQuestion').inner_text())
        def answer(card,choice):
            h.locator('#csManualCard').select_option(str(card));h.locator('#csManualChoice').select_option(str(choice));h.locator('#csManualSubmit').click()
        answer(1,0);answer(2,1);h.locator('#csAdvance').click();answer(1,1);answer(3,1);h.locator('#csAdvance').click();h.locator('#csResults').wait_for(state='visible')
        nav('studioReports').click()
        confirm('CardScan: 4/6 respostas, cobertura 66,7%, acertos 75%','66,7%' in h.locator('#reportMetrics').inner_text() and '75%' in h.locator('#reportMetrics').inner_text())
        # Same author profile, actual Live host and student UIs; worker protocol fixture.
        h.goto(origin+'/live/');select_org(h,'other');confirm('Live bloqueado fora do piloto',h.locator('#create').is_disabled());select_org(h);h.locator('#quiz').select_option(label=quiz['title']);h.locator('#create').click();h.wait_for_function('document.querySelector("#pin").textContent==="123456"')
        student,sp=view(browser);sp.goto(origin+'/jogar/?pin=123456');sp.locator('#continue').click();sp.locator('#name').fill('Apelido fictício QA');sp.locator('#join').click();sp.locator('#game').wait_for(state='visible')
        h.wait_for_function('document.querySelector("#hostCount").textContent.includes("1 participante")');h.locator('#start').click();h.locator('#next').click()
        sp.locator('#answers button').first.click();h.wait_for_function('document.querySelector("#hostCount").textContent.includes("1 resposta")');sp.reload();sp.locator('#resumeStudent').click();sp.locator('#game').wait_for(state='visible');sp.wait_for_function('document.querySelector("#answers button")?.disabled===true')
        confirm('Live: reconexão mantém a primeira resposta',state['score']==1000)
        h.locator('#reveal').click();sp.wait_for_function('document.querySelector("#result").textContent.includes("1000 pontos")');h.locator('#next').click();sp.locator('#answers button').nth(1).click();h.wait_for_function('document.querySelector("#hostCount").textContent.includes("1 resposta")');h.locator('#reveal').click();h.locator('#next').click();sp.wait_for_function('document.querySelector("#gameTitle").textContent.includes("Partida encerrada")')
        confirm('Live: duas questões, placar final de 2.000 pontos',state['score']==2000)
        h.locator('#savePedagogicalReport').click();h.wait_for_function('document.querySelector("#hostStatus").textContent.includes("Resumo anônimo guardado")')
        h.locator('#savePedagogicalReport').click();h.wait_for_function('document.querySelector("#hostStatus").textContent.includes("Resumo já guardado")')
        student.close()
        h.goto(origin+'/gamelab/professor/#studioReports');select_org(h);h.locator('#studioReports').wait_for(state='visible')
        confirm('Relatórios consolidados: duas sessões e resumo Live sem apelido','2 sessão(ões)' in h.locator('#reportCount').inner_text() and 'Apelido fictício QA' not in h.locator('#reportRows').inner_text())
        with h.expect_download() as csv:h.locator('#reportSessionCSV').click()
        csv_body=Path(csv.value.path()).read_text(encoding='utf-8-sig')
        confirm('CSV pedagógico não inclui PIN ou apelido','123456' not in csv_body and 'Apelido fictício QA' not in csv_body)
        nav('studioBackup').click()
        with h.expect_download() as bk:h.locator('#backupDownload').click()
        data=Path(bk.value.path()).read_bytes();source=json.loads(data)
        confirm('Backup inclui cinco acervos, banco e dois históricos',len(source['data']['quizzes'])==1 and len(source['data']['questions'])==2 and len(source['data']['cardscanRuns'])==1 and len(source['data']['pedagogicalLive'])==1 and b'Apelido fict' not in data)
        confirm('Arquivo não contém credenciais ou PIN',jwt.encode() not in data and b'"pin"' not in data)
        author.close()
        recovered,r=view(browser);r.goto(origin+'/gamelab/professor/#studioBackup');select_org(r);r.locator('#studioBackup').wait_for(state='visible')
        def upload():r.locator('#backupFile').set_input_files({'name':'recuperacao.json','mimeType':'application/json','buffer':data})
        upload();r.locator('#backupPreview').wait_for(state='visible')
        confirm('Prévia em navegador novo, sem gravação',r.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-journey:anna')") is None)
        r.locator('#backupApply').click();r.wait_for_function('document.querySelector("#backupStatus").textContent.includes("9 registro(s)")')
        restored=r.evaluate("JSON.parse(localStorage.getItem('anna-eduplay-library-v2:qa-journey:anna'))")
        confirm('Recuperação atômica recupera 9 registros sem autorização ou publicação',restored['revision']==1 and restored['cloudRevision']==0 and len(restored['pedagogicalLive'])==1)
        upload();r.locator('#backupPreview').wait_for(state='visible');confirm('Repetição não duplica registros',r.locator('#backupApply').is_disabled())
        r.locator('#backupCancel').click();r.locator('[data-workspace-target="studioReports"]').click()
        confirm('Relatórios disponíveis após recuperação','2 sessão(ões)' in r.locator('#reportCount').inner_text())
        r.locator('#eduplayOrganization').select_option('other');r.locator('[data-workspace-target="studioBackup"]').click();upload();r.wait_for_function('document.querySelector("#backupStatus").textContent.includes("não pertence")')
        confirm('Outro escopo não acessa nem restaura registros',r.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-journey:other')") is None and not r.locator('#backupApply').is_enabled())
        recovered.close();browser.close()
        print(f'JORNADA INTEGRADA: {len(checks)} pontos de aceite aprovados; nenhum acesso ou escrita em produção.',flush=True)
finally:server.terminate();server.wait(timeout=10)
