"""Private aggregate reporting with synthetic CardScan sessions and host summaries."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,time,socket,subprocess,base64
from urllib.parse import urlparse
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
uid='qa-reports';jwt='h.'+base64.urlsafe_b64encode(json.dumps({'sub':uid,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')+'.s'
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
try:
    time.sleep(.3)
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-sandbox'])
        author=browser.new_context(viewport={'width':390,'height':900},accept_downloads=True);author.route('**/*',fixture);page=author.new_page()
        page.goto(origin+'/gamelab/professor/#studioReports');page.locator('#eduplayOrganization').wait_for(timeout=15000)
        assert page.locator('#studioReports').is_hidden()
        # Use the real engines in a synthetic browser vault, never a production account.
        page.evaluate("""async()=>{
           const {newSession,recordAnswers,nextQuestion,DEMO_QUIZ}=await import('/assets/cardscan-engine.mjs');
           const {createLiveSummary,saveLiveSummary}=await import('/assets/pedagogical-reports.mjs');
           const v=window.AnnaScopedLibrary.open(localStorage,'qa-reports','anna'),at='2026-12-27T01:00:00Z';
           function make(sim,id,title){let r=newSession({...DEMO_QUIZ,title,subject:'Computação',grade:'2º ano'},3,{id,simulation:sim,now:at});
             r=recordAnswers(r,[{card:1,choice:0},{card:2,choice:0}],{now:at}).run;r=nextQuestion(r,{now:at});
             r=recordAnswers(r,[{card:1,choice:1},{card:2,choice:0}],{now:at}).run;return nextQuestion(r,{now:at})}
           v.replace({cardscanRuns:[make(false,'qa-real','=Ciências QA'),make(true,'qa-sim','Simulação QA'),newSession(DEMO_QUIZ,3,{id:'qa-open',now:at})],quizzes:[]},0);
           const identity={userId:'qa-reports',organizationId:'anna',role:'master'},choices=[{id:'anna',name:'AnnA One',role:'master'}];
           const room={requestId:'12345678-1234-4123-8123-123456789abc',pin:'123456',userId:'qa-reports',organizationId:'anna',simulation:false,participation:'team',quizTitle:'Jogo coletivo QA',quizSubject:'Maker'};
           const snap={pin:'123456',host:true,phase:'finished',simulation:false,participation:'team',count:2,index:1,playerCount:2,roster:[{name:'Identificador privado',score:3000},{name:'Outro privado',score:1000}]};
           saveLiveSummary(v,createLiveSummary({room,snapshot:snap,identity,choices,now:at}));
        }""")
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#studioReports').wait_for(state='visible')
        assert '2 sessão(ões)' in page.locator('#reportCount').inner_text()
        metrics=page.locator('#reportMetrics').inner_text();assert '66,7%' in metrics and '75%' in metrics
        assert page.locator('#reportRows .report-row').count()==2
        before=page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-reports:anna')")
        page.locator('#reportRows details summary').click()
        assert page.locator('#reportRows table tbody tr').count()==2
        assert 'Identificador privado' not in page.locator('#reportRows').inner_text()
        with page.expect_download() as out:page.locator('#reportSessionCSV').click()
        data=Path(out.value.path()).read_text(encoding='utf-8-sig')
        assert 'SIMULAÇÃO' not in data and 'Outro privado' not in data and "'=Ciências QA" in data and '66,7' in data
        with page.expect_download() as out:page.locator('#reportQuestionCSV').click()
        data=Path(out.value.path()).read_text(encoding='utf-8-sig');assert len(data.splitlines())==3 and 'Qual seta' not in data
        page.locator('#reportSimulation').select_option('simulation')
        assert '1 sessão(ões)' in page.locator('#reportCount').inner_text() and 'SIMULAÇÃO' in page.locator('#reportModeLabel').inner_text()
        with page.expect_download() as out:page.locator('#reportSessionCSV').click()
        assert 'simulacao' in out.value.suggested_filename and 'Jogo coletivo QA' not in Path(out.value.path()).read_text()
        page.locator('#reportSimulation').select_option('operational')
        page.locator('#reportSource').select_option('cardscan')
        page.locator('#reportFrom').fill('2026-12-26');page.locator('#reportTo').fill('2026-12-26');assert '1 sessão(ões)' in page.locator('#reportCount').inner_text()
        page.locator('#reportSearch').fill('ciencias');assert '1 sessão(ões)' in page.locator('#reportCount').inner_text()
        page.locator('#reportFrom').fill('2026-12-27');assert 'período válido' in page.locator('#reportNotice').inner_text();assert page.locator('#reportSessionCSV').is_disabled()
        page.locator('#reportFrom').fill('');page.locator('#reportTo').fill('');page.locator('#reportSearch').fill('');page.locator('#reportStatus').select_option('open')
        assert '1 sessão(ões)' in page.locator('#reportCount').inner_text() and 'Sem base' in page.locator('#reportMetrics').inner_text()
        assert page.locator('#reportQuestionCSV').is_disabled()
        page.locator('#reportStatus').select_option('closed');page.locator('#reportSource').select_option('all')
        page.locator('#reportRows details summary').click()
        for width in [320,390,768,1024,1440,1600]:
            page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow relatórios {width}'
        assert page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-reports:anna')")==before
        page.locator('#eduplayOrganization').select_option('other')
        assert page.locator('#studioReports').is_hidden() and page.locator('#reportRows').inner_text()==''
        assert page.locator('#studioNavigator [data-workspace-target="studioReports"]').is_hidden()
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#studioNavigator [data-workspace-target="studioReports"]').click()
        assert '2 sessão(ões)' in page.locator('#reportCount').inner_text()
        print('OK CardScan e Live, cobertura 66,7%, acertos 75%, simulação isolada, CSV aggregate, período Brasília, escopo e 6 resoluções, dados preservados.')
        author.close();browser.close()
finally:server.terminate();server.wait(timeout=10)
