from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess, json, time, socket, base64
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(.5)
 with sync_playwright() as p:
  browser=p.chromium.launch(args=['--no-sandbox'])
  for width in [390,768,1024,1440,1600]:
   ctx=browser.new_context(viewport={'width':width,'height':900})
   signed_in={'yes':False}
   uid='fixture-user'
   payload=base64.urlsafe_b64encode(json.dumps({'sub':uid,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')
   jwt='header.'+payload+'.signature'
   def route_fixture(route):
    u=route.request.url
    if u.startswith(origin):return route.continue_()
    if u.startswith('https://esm.sh/@neondatabase/auth'):
     session={'data':{'user':{'id':uid,'email':'fixture@example.test'},'session':{'access_token':jwt}}} if signed_in['yes'] else {'data':None}
     return route.fulfill(status=200,content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body='export function createAuthClient(){return {getSession:async()=>('+json.dumps(session)+')}}')
    if u.endswith('/v1/eduplay/context'):
     headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization','Access-Control-Allow-Methods':'GET, OPTIONS'}
     if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
     return route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps({'authenticated':True,'user_id':uid,'master':False,'scope':'eduplay-context-v1','institutions':[{'id':'fixture-a','name':'Organização A','role':'teacher'},{'id':'fixture-b','name':'Organização B','role':'teacher'}]}))
    return route.abort()
   ctx.route('**/*',route_fixture)
   page=ctx.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
   q=lambda title,id:dict(title=title,id=id,subject='Ciências',questions=[dict(prompt='Animal?',options=['Gato','Pedra','Sol','Copo'],correct=0,type='multiple',difficulty='medium',timeLimit=45,pointsMultiplier=2)])
   old=q('Existente','old');new=q('Importado','new')
   page.goto(origin+'/gamelab/professor/#cardScan');assert page.locator('#gamelab').is_hidden();assert page.locator('#cardScan').is_hidden()
   page.evaluate('q=>localStorage.setItem("anna-eduplay-quizzes-v1", JSON.stringify([q]))',old)
   signed_in['yes']=True
   page.reload()
   try:page.locator('#eduplayOrganization').wait_for(state='visible',timeout=10000)
   except Exception:print('AUTH UI:',page.locator('#authStatus').inner_text(),'ERRORS:',errors,flush=True);raise
   assert page.locator('#gamelab').is_hidden()
   page.locator('#eduplayOrganization').select_option('fixture-a')
   page.locator('#gamelab').wait_for(state='visible')
   page.wait_for_function('Math.abs(document.querySelector("#cardScan").getBoundingClientRect().top)<100')
   assert page.locator('#cardScan').is_visible()
   data={'name':'quizzes.json','mimeType':'application/json','buffer':json.dumps({'quizzes':[new]}).encode()}
   assert page.locator('#quizList').get_by_text('Existente').count()==0
   page.locator('#importQuizzes').set_input_files(data)
   page.wait_for_function('document.querySelector("#quizList").textContent.includes("Importado")')
   page.locator('#importQuizzes').set_input_files(data)
   page.wait_for_timeout(150)
   key='anna-eduplay-library-v2:'+uid+':fixture-a'
   assert len(page.evaluate('k=>JSON.parse(localStorage.getItem(k)).quizzes',key))==1
   assert page.evaluate('JSON.parse(localStorage.getItem("anna-eduplay-quizzes-v1"))')==[old]
   page.locator('#eduplayOrganization').select_option('fixture-b')
   assert page.locator('#quizList').get_by_text('Importado').count()==0
   page.locator('#eduplayOrganization').select_option('fixture-a')
   assert page.locator('#quizList').get_by_text('Importado').is_visible()
   original_id=page.evaluate('k=>JSON.parse(localStorage.getItem(k)).quizzes[0].id',key)
   page.locator('#quizList .quiz-row').filter(has_text='Importado').get_by_role('button',name='Editar',exact=True).click()
   page.locator('#quizTitle').fill('Quiz revisado')
   page.locator('#quizGrade').fill('3º ano')
   page.locator('#quizTags').fill('revisão, animais')
   page.locator('#saveToBank').click()
   page.wait_for_function('document.querySelector("#bankMessage").textContent.includes("adicionada")')
   page.locator('#cancelEdit').click()
   page.locator('#continueDraft').click()
   assert page.locator('#quizTitle').input_value()=='Quiz revisado'
   assert page.locator('#quizGrade').input_value()=='3º ano'
   page.locator('#saveQuiz').click()
   page.wait_for_function('document.querySelector("#quizList").textContent.includes("Quiz revisado")')
   after=page.evaluate('k=>JSON.parse(localStorage.getItem(k))',key)
   assert len(after['quizzes'])==1 and after['quizzes'][0]['id']==original_id and after['quizzes'][0]['tags']==['revisão','animais'] and after['draft'] is None
   row=page.locator('#quizList .quiz-row').filter(has_text='Quiz revisado')
   row.get_by_role('button',name='Arquivar',exact=True).click()
   page.locator('#quizState').select_option('archived')
   assert row.is_visible()
   row.get_by_role('button',name='Restaurar',exact=True).click()
   page.locator('#quizState').select_option('active')
   row.get_by_role('button',name='Disponibilizar no Quiz Arena').click()
   page.wait_for_function('document.querySelector("#quizList").textContent.includes("Cópia local disponível")')
   row.get_by_role('button',name='Retirar cópia local').click()
   page.wait_for_function('!document.querySelector("#quizList").textContent.includes("Cópia local disponível")')
   page.locator('#openBank').click()
   assert page.locator('#bankPanel').is_visible()
   select=page.locator('#bankResults input[type=checkbox]').first
   select.check()
   page.locator('#newBankQuiz').click()
   assert page.locator('#editor').is_visible() and page.locator('#questions .game-question').count()==1
   assert page.locator('#questions .prompt').input_value()=='Animal?'
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')

   page.goto(origin+'/quiz-arena/')
   assert page.locator('#arenaList').get_by_text('Importado').count()==0
   assert page.locator('#arenaList').get_by_text('Existente').count()==0
   page.locator('#arenaImport').set_input_files(data)
   page.wait_for_function('document.querySelector("#arenaImportStatus").textContent.includes("1 quiz")')
   page.locator('#arenaImport').set_input_files(data)
   page.wait_for_function('document.querySelector("#arenaImportStatus").textContent.includes("1 já existente")')
   page.locator('#arenaList .quiz-row').filter(has_text='Importado').get_by_role('button',name='Jogar').click()
   page.locator('#arenaAnswers button').first.click()
   page.locator('#arenaNext').click()
   assert 'Você acertou 1 de 1' in page.locator('#arenaQuestion').inner_text()
   count_results='Object.keys(localStorage).filter(k=>k.startsWith("anna-eduplay-arena-result-v3:")).length'
   page.wait_for_function(count_results+'===1')
   assert page.locator('#arenaResultPanel').get_by_text('2000 / 2000').is_visible()
   page.reload()
   page.locator('#arenaResume').click()
   assert 'Você acertou 1 de 1' in page.locator('#arenaQuestion').inner_text()
   assert page.evaluate(count_results)==1
   page.locator('#arenaClose').click()
   page.locator('summary').filter(has_text='Resultados e histórico').click()
   assert page.locator('#arenaHistory').get_by_text('Importado',exact=True).is_visible()
   page.locator('#arenaHistory').get_by_role('button',name='Arquivar').click()
   page.locator('#historyVisibility').select_option('archived')
   assert page.locator('#arenaHistory').get_by_text('Importado',exact=True).is_visible()
   page.locator('#arenaHistory').get_by_role('button',name='Restaurar').click()
   page.locator('#historyVisibility').select_option('active')
   page.locator('#arenaMode').select_option('practice')
   page.locator('#arenaList .quiz-row').filter(has_text='Importado').get_by_role('button',name='Jogar').click()
   assert 'sem limite' in page.locator('#arenaTimer').inner_text()
   page.reload()
   page.locator('#arenaResume').click()
   assert 'sem limite' in page.locator('#arenaTimer').inner_text()
   page.locator('#arenaDisplayMode').select_option('buttons')
   assert page.locator('#arenaQuestion').is_hidden()
   assert page.locator('#arenaAnswers button').nth(1).inner_text()=='B'
   page.locator('#arenaAnswers button').nth(1).click()
   page.locator('#arenaNext').click()
   assert 'Você acertou 0 de 1' in page.locator('#arenaQuestion').inner_text()
   assert page.evaluate(count_results)==2
   page.locator('#arenaClose').click()
   page.locator('#arenaList .quiz-row').filter(has_text='Importado').get_by_role('button',name='Jogar').click()
   page.locator('#arenaClose').click()
   assert 'Tentativa interrompida' in page.locator('#arenaProgress').inner_text()
   assert page.evaluate(count_results)==3
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
   assert not errors,errors
   print(f'{width}px: bloqueio sem sessão, isolamento A/B, edição/rascunho, arquivo, publicação/retirada, banco reutilizado, Arena cronometrada/treino, recuperação, arquivo e interrupção OK',flush=True)
   ctx.close()
  browser.close()
finally:server.terminate();server.wait()
