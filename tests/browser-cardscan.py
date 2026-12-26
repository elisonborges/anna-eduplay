"""CardScan through real GameLab controls, local detector and synthetic camera stream."""
from playwright.sync_api import sync_playwright
import json,time,socket,subprocess,base64,tempfile,os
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
try:
    time.sleep(.3)
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as p:
        camera=os.path.join(tmp,'qa.y4m');subprocess.run(['node','tests/cardscan-camera-fixture.cjs',camera],check=True)
        browser=p.chromium.launch(args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture='+camera])
        author=browser.new_context(viewport={'width':390,'height':900},accept_downloads=True);author.grant_permissions(['camera'],origin=origin);author.route('**/*',fixture)
        page=author.new_page();page.goto(origin+'/gamelab/professor/#cardScan')
        page.locator('#eduplayOrganization').wait_for(timeout=15000);assert not page.locator('#cardScan').is_visible()
        page.locator('#eduplayOrganization').select_option('other');assert not page.locator('#cardScan').is_visible()
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#cardScan').wait_for(state='visible')
        page.wait_for_function('Math.abs(document.querySelector("#cardScan").getBoundingClientRect().top)<100 && document.querySelector("#cardScan").getClientRects().length>0')
        page.on('dialog',lambda x:x.accept())
        page.locator('#csCount').fill('4');page.locator('#csPreparePrint').click();page.locator('#csPrintPreview').wait_for(state='visible')
        assert page.locator('#csPrintCards .cs-print-card').count()==4
        assert '1 folha(s) A4' in page.locator('#csPrintCount').inner_text()
        # Check the print-only sheet and real raster copy, without sending anything to a printer.
        page.evaluate("""()=>{window.print=()=>{const c=document.querySelector('#csPrintDocument canvas'); window.__printCheck={count:document.querySelectorAll('#csPrintDocument .cs-print-card').length,black:c.getContext('2d').getImageData(45,45,1,1).data[0]===0}}}""")
        page.locator('#csPrint').click();assert page.evaluate('window.__printCheck')=={'count':4,'black':True}
        page.locator('#csClosePrint').click();page.locator('#csCount').fill('3');print('OK cartões e impressão',flush=True)
        # First validate synthetic camera path and actual detector; no external video upload.
        page.locator('#csDemo').click();page.locator('#csRun').wait_for(state='visible')
        page.locator('#csCameraStart').click();page.locator('#csVideo').wait_for(state='visible',timeout=20000)
        page.locator('#csDetected').get_by_text('001 · A',exact=True).wait_for(timeout=20000)
        page.locator('#csDetected').get_by_text('002 · B',exact=True).wait_for(timeout=20000)
        page.locator('#csCameraStop').click();assert not page.locator('#csVideo').is_visible()
        page.locator('#csApply').click();assert '2 / 3' in page.locator('#csCoverage').inner_text();print('OK câmera sintética e confirmação',flush=True)
        # Existing response cannot be overwritten automatically. Simulated image adds card 3.
        page.locator('#csSample').click();page.locator('#csDetected').get_by_text('003 · C',exact=True).wait_for(timeout=15000)
        page.locator('#csApply').click();assert '3 / 3' in page.locator('#csCoverage').inner_text()
        page.locator('#csManualCard').select_option('2');page.locator('#csManualChoice').select_option('0');page.locator('#csManualSubmit').click()
        assert 'Manual' in page.locator('#csResponseRows tr').nth(1).inner_text()
        page.locator('#csProject').click();page.locator('#csPresentation').wait_for(state='visible');assert page.locator('#csPresentationOptions li').count()==4
        page.locator('#csPresentationClose').click();page.locator('#csAdvance').click()
        assert 'Questão 2 de 2' in page.locator('#csQuestionNumber').inner_text()
        # Verify reading from a file produced by real printed marker canvas.
        page.locator('#csPreparePrint').click();page.locator('#csPrintPreview').wait_for(state='visible')
        png=page.locator('#csPrintCards canvas').first.evaluate("c=>c.toDataURL('image/png').split(',')[1]")
        page.locator('#csClosePrint').click()
        page.locator('#csImage').set_input_files({'name':'marker-1.png','mimeType':'image/png','buffer':base64.b64decode(png)})
        page.locator('#csDetected').get_by_text('001 · A',exact=True).wait_for(timeout=15000)
        page.locator('#csApply').click();page.locator('#csAdvance').click();page.locator('#csResults').wait_for(state='visible')
        assert 'SIMULAÇÃO' in page.locator('#csReportSummary').inner_text();print('OK imagem, rodada, relatório',flush=True)
        with page.expect_download() as d:page.locator('#csExport').click()
        assert 'simulacao' in d.value.suggested_filename
        # Scope hides local sessions and camera; same account can resume history.
        page.locator('#eduplayOrganization').select_option('other');assert not page.locator('#cardScan').is_visible()
        page.locator('#eduplayOrganization').select_option('anna');page.locator('#cardScan').wait_for(state='visible')
        assert '1 sessão' in page.locator('#csHistoryCount').inner_text()
        # Author a quiz in the existing GameLab, then select the exact quiz in CardScan.
        page.locator('#newQuiz').click();page.locator('#quizTitle').fill('QA CardScan do acervo')
        page.locator('#questions .prompt').first.fill('Qual é a primeira letra?')
        for i,t in enumerate(['A','B','C','D']):page.locator('#questions .option').nth(i).fill(t)
        page.locator('#questions').get_by_role('radio',name='Marcar alternativa A como correta').click()
        page.locator('#saveQuiz').click();page.locator('#quizList').get_by_text('QA CardScan do acervo',exact=True).wait_for()
        page.locator('#csRefresh').click();page.locator('#csQuiz').select_option(label='QA CardScan do acervo · 1 questão(ões)')
        page.locator('#csCount').fill('2');page.locator('#csStart').click()
        assert 'Qual é a primeira letra?' in page.locator('#csQuestion').inner_text();print('OK quiz real reaproveitado',flush=True)
        page.locator('#csManualCard').select_option('1');page.locator('#csManualChoice').select_option('0');page.locator('#csManualSubmit').click()
        for width in [390,768,1024,1440,1600]:
            page.set_viewport_size({'width':width,'height':900})
            assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),f'Overflow {width}'
        page.locator('#csAdvance').click();page.locator('#csResults').wait_for(state='visible')
        assert '2 cartões' in page.locator('#csReportSummary').inner_text()
        assert page.locator('#quizList').get_by_text('QA CardScan do acervo',exact=True).is_visible()
        page.reload();page.locator('#eduplayOrganization').wait_for(timeout=15000);page.locator('#eduplayOrganization').select_option('anna');page.locator('#cardScan').wait_for(state='visible')
        assert '2 sessão' in page.locator('#csHistoryCount').inner_text()
        page.locator('#cardScan .cs-history summary').click()
        with page.expect_download() as backup:page.locator('#csBackup').click()
        page.locator('#csRestore').set_input_files(backup.value.path())
        page.get_by_text('0 sessão(ões) acrescentada(s); dados existentes preservados.',exact=True).wait_for(timeout=15000)
        author.close();browser.close()
    print('OK: Portal, cartas A4, vídeo falso 3 quadros, imagem, manual, revisão, modo apresentação, relatório, quiz reaproveitado, duas sessões e 5 resoluções.')
finally:server.terminate();server.wait(timeout=10)
