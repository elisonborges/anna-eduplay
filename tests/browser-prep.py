"""Preparation assistant with scoped activity catalog and delivery constraints."""
from playwright.sync_api import sync_playwright
import json,time,socket,subprocess,base64
from urllib.parse import urlparse
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
uid='qa-workspace';jwt='h.'+base64.urlsafe_b64encode(json.dumps({'sub':uid,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')+'.s'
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
        author=browser.new_context(viewport={'width':390,'height':900});author.route('**/*',fixture);page=author.new_page()
        page.goto(origin+'/gamelab/professor/#studioPrep');page.locator('#eduplayOrganization').wait_for(timeout=15000)
        assert page.locator('#studioPrep').is_hidden()
        page.evaluate("""async()=>{const v=AnnaScopedLibrary.open(localStorage,'qa-workspace','anna'),q={prompt:'QA?',type:'boolean',options:['Sim','Não'],correct:0};
        v.replace({quizzes:[{id:'q1',title:'Quiz de ciências QA',subject:'Robótica',questions:[q]},{id:'q2',title:'Arquivado QA',questions:[q],archivedAt:new Date().toISOString()}]},0);
        const {DEMO_STUDY,saveStudy}=await import('/assets/study-engine.mjs');saveStudy(v,{...DEMO_STUDY,title:'Revisão de robótica QA'},{makeId:()=> 'deck'});
        }""")
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#studioPrep').wait_for(state='visible')
        assert page.locator('#prepOption').input_value()=='study'
        assert page.locator('#prepActivity option').count()==2
        page.locator('#prepSearch').fill('ROBOTICA');assert page.locator('#prepActivity option').count()==2
        page.locator('#prepActivity').select_option('deck');page.locator('#prepSteps input').first.check();before=page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-workspace:anna')")
        page.locator('#prepAction').click();page.locator('#studyLab').wait_for(state='visible')
        assert page.locator('#slLibrary').get_by_text('Revisão de robótica QA',exact=True).is_visible()
        page.locator('[data-workspace-target="studioPrep"]').click()
        assert page.locator('#prepActivity').input_value()=='deck' and '1 de 3' in page.locator('#prepProgress').inner_text()
        page.locator('#prepGoal').select_option('assess');assert page.locator('#prepOption').input_value()=='live'
        assert 'PIN de seis dígitos' in page.locator('#prepSteps').inner_text()
        page.locator('#prepOption').select_option('quiz');assert page.locator('#prepActivity option').count()==2
        assert 'Arquivado QA' not in page.locator('#prepActivity').inner_text()
        page.locator('#prepResource').select_option('cards');assert page.locator('#prepOption').input_value()=='card'
        page.locator('#prepUnits').fill('101');page.locator('#prepGenerate').click();assert page.locator('#prepResults').is_hidden()
        page.locator('#prepUnits').fill('100');page.locator('#prepGenerate').click();assert page.locator('#prepResults').is_visible()
        page.locator('#prepSteps input').first.check();assert '1 de 3' in page.locator('#prepProgress').inner_text()
        for width in [320,390,768,1024,1440,1600]:
            page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow preparação {width}'
        page.locator('#prepResource').select_option('offline');assert page.locator('#prepLink').get_attribute('href')=='../../offline/'
        assert 'não é revogável' in page.locator('#prepSteps').inner_text() and page.locator('#prepClassroom').is_hidden()
        page.locator('#prepResource').select_option('lan');page.locator('#prepUnits').fill('6');page.locator('#prepGoal').select_option('collaborate');assert page.locator('#prepOption').input_value()=='lan'
        page.locator('#prepUnits').fill('7');page.locator('#prepGenerate').click();assert 'lan' not in page.locator('#prepOption option').evaluate_all('(els)=>els.map(e=>e.value)')
        page.locator('#eduplayOrganization').select_option('other');page.locator('[data-workspace-target="studioPrep"]').click()
        assert page.locator('#prepOption').input_value()=='quiz' and page.locator('#prepOption option').count()==1
        assert 'Ciências QA' not in page.locator('#prepActivity').inner_text() and 'Revisão de robótica QA' not in page.locator('#prepActivity').inner_text()
        page.locator('#prepResource').select_option('cards');assert page.locator('#prepResults').is_hidden() and 'Não há modalidade' in page.locator('#prepNotice').inner_text()
        assert page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-workspace:anna')")==before
        assert page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-workspace:other')") is None
        print('OK roteiro, acervo ativo e navegação, Live/CardScan/LAN/offline, limites, checklist, escopo, 6 larguras e nenhuma mutação.')
        author.close();browser.close()
finally:server.terminate();server.wait(timeout=10)
