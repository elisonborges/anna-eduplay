"""Unified recovery: download, dry run and restore into another browser context."""
from playwright.sync_api import sync_playwright
import json,time,socket,subprocess,base64,os
from pathlib import Path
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
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
        first=browser.new_context(accept_downloads=True,viewport={'width':390,'height':900});first.route('**/*',fixture)
        page=first.new_page();page.goto(origin+'/gamelab/professor/#studioBackup');page.locator('#eduplayOrganization').wait_for(timeout=15000)
        assert page.locator('#studioBackup').is_hidden()
        page.evaluate("""async()=>{const v=AnnaScopedLibrary.open(localStorage,'qa-workspace','anna'),q={prompt:'QA?',type:'boolean',options:['Sim','Não'],correct:0};
        v.replace({quizzes:[{id:'quiz',title:'Quiz de recuperação QA',questions:[q]}],questions:[{id:'bank',...q}]},0);
        const {DEMO,saveGame}=await import('/assets/interactive-games.mjs');saveGame(v,DEMO,{makeId:()=> 'game'});
        const {DEMO_MISSION,saveMission}=await import('/assets/mission-engine.mjs');saveMission(v,DEMO_MISSION,{makeId:()=> 'mission'});
        const {DEMO_LESSON,saveLesson}=await import('/assets/lesson-engine.mjs');saveLesson(v,DEMO_LESSON,{makeId:()=> 'lesson'});
        const {DEMO_STUDY,saveStudy}=await import('/assets/study-engine.mjs');saveStudy(v,DEMO_STUDY,{makeId:()=> 'study'});
        const {newSession,DEMO_QUIZ}=await import('/assets/cardscan-engine.mjs');let old=v.read();v.replace({cardscanRuns:[newSession(DEMO_QUIZ,3,{id:'sim',simulation:true})]},old.revision);
        const {saveLiveSummary}=await import('/assets/pedagogical-reports.mjs');saveLiveSummary(v,{format:'anna-eduplay-live-summary-v1',id:'12345678-1234-4123-8123-123456789abc',title:'Simulação QA',subject:'',grade:'',simulation:true,status:'closed',participation:'individual',units:1,planned:1,reached:1,totalPoints:1000,minPoints:1000,maxPoints:1000,recordedAt:new Date().toISOString()});}""")
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#studioBackup').wait_for(state='visible')
        with page.expect_download() as download:page.locator('#backupDownload').click()
        data=Path(download.value.path()).read_bytes();assert len(json.loads(data)['data'])==9
        first.close()
        second=browser.new_context(viewport={'width':390,'height':900});second.route('**/*',fixture);page=second.new_page()
        page.goto(origin+'/gamelab/professor/#studioBackup');page.locator('#eduplayOrganization').wait_for(timeout=15000);page.locator('#eduplayOrganization').select_option('anna')
        page.locator('#studioBackup').wait_for(state='visible')
        def upload():page.locator('#backupFile').set_input_files({'name':'recuperacao.json','mimeType':'application/json','buffer':data})
        upload();page.locator('#backupPreview').wait_for(state='visible');assert page.locator('#backupRows .backup-row').count()==9
        assert page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-workspace:anna')") is None
        for width in [320,390,768,1024,1440,1600]:
            page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow {width}'
        page.locator('#backupApply').click();assert '8 registro(s)' in page.locator('#backupStatus').inner_text()
        restored=page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-workspace:anna')");assert len(json.loads(restored)['pedagogicalLive'])==1
        upload();page.locator('#backupPreview').wait_for(state='visible');assert page.locator('#backupApply').is_disabled()
        page.locator('#backupCancel').click();assert page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-workspace:anna')")==restored
        page.locator('[data-workspace-target="studioCatalog"]').click();assert '5 de 5' in page.locator('#catalogCount').inner_text()
        page.locator('[data-workspace-target="studioReports"]').click();page.locator('#reportSimulation').select_option('simulation');page.locator('#reportStatus').select_option('all');assert '2 sessão(ões)' in page.locator('#reportCount').inner_text()
        page.locator('[data-workspace-target="studioBackup"]').click();page.locator('#eduplayOrganization').select_option('other')
        page.locator('[data-workspace-target="studioBackup"]').click();upload();page.wait_for_function("document.querySelector('#backupStatus').textContent.includes('não pertence')")
        assert page.locator('#backupApply').is_disabled() and page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-workspace:other')") is None
        assert page.evaluate("localStorage.getItem('anna-eduplay-library-v2:qa-workspace:anna')")==restored
        print('OK download, prévia sem mutação, recuperação de oito registros em novo navegador, relatórios, idempotência, isolamento e seis larguras.')
        second.close();browser.close()
finally:server.terminate();server.wait(timeout=10)
