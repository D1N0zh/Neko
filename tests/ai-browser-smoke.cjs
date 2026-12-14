const assert=require("node:assert/strict");
const http=require("node:http");
const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require(process.env.KOIN_PLAYWRIGHT_MODULE||"playwright");
const assets=path.resolve(__dirname,"../app/src/main/assets");
const server=http.createServer((req,res)=>{
  const file=path.resolve(assets,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));
  if(!file.startsWith(assets+path.sep)){res.writeHead(403).end();return}
  fs.readFile(file,(error,body)=>{if(error){res.writeHead(404).end();return}res.setHeader("Content-Type",({".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png"})[path.extname(file)]||"application/octet-stream");res.end(body)});
});
(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const browser=await chromium.launch({headless:true}),url=`http://127.0.0.1:${server.address().port}/index.html`;
  let scenarios=0;
  try{
    for(const language of ["it","en"])for(const theme of ["light","dark"])for(const width of [360,430]){
      console.log(`Checking AI trial ${language}/${theme}/${width}`);
      const context=await browser.newContext({viewport:{width,height:844},locale:language});
      await context.addInitScript(({language,theme})=>{
        localStorage.setItem("neko_language",language);localStorage.setItem("neko_theme",theme);
        localStorage.setItem("micio_v5_moves",JSON.stringify([{id:"PRIVATE_ID",date:"11/12/2026",valueDate:"11/12/2026",amount:-9.99,category:"Cibo",description:"PRIVATE_DESCRIPTION",note:"PRIVATE_NOTE"}]));
        window.NekoApp={openAiStudio(){window.studioOpened=(window.studioOpened||0)+1}};
      },{language,theme});
      const page=await context.newPage(),errors=[],external=[];page.setDefaultTimeout(12000);
      page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(!r.url().startsWith(url.replace('/index.html','')))external.push(r.url())});
      await page.goto(url);await page.waitForFunction(()=>!document.body.classList.contains("home-loading"));
      const before=await page.evaluate(()=>({storage:{...localStorage},moves:JSON.stringify(moves)}));
      await page.locator('.nav button[data-screen="stats"]').click();
      const baseTotals=await page.locator("#statsOverview, .statsOverview").innerText();
      await page.locator("#openAiLab").click();assert.equal(await page.locator("#aiLabPanel").isVisible(),true);
      const cells=await page.locator("#aiLabTotals tr").evaluateAll(rows=>rows.map(row=>[...row.querySelectorAll("td")].map(td=>td.textContent)));
      assert.equal(cells.length,3);assert.match(cells[0][2],/1[.,]?347[.,]00/);
      assert.equal(await page.locator("#aiLabIssuesBox").isVisible(),false);
      await page.evaluate(()=>{document.execCommand=command=>{window.copiedTrial=document.activeElement.value;return command==="copy"}});
      await page.locator("#aiLabCopy").click();const copied=await page.evaluate(()=>window.copiedTrial);
      assert.equal(copied,await page.locator("#aiLabPrompt").inputValue());assert.doesNotMatch(copied,/PRIVATE_|refundOf|transactionId/);
      assert.match(copied,language==="it"?/Rispondi in italiano e in testo semplice/:/Reply in English in plain text/);
      await page.locator("#aiLabOpenStudio").click();assert.equal(await page.evaluate(()=>window.studioOpened),1);assert.deepEqual(external,[]);
      await page.locator('[data-ai-case="incomplete"]').click();
      assert.equal(await page.locator("#aiLabTotals tr").count(),4);assert.equal(await page.locator("#aiLabIssues li").count(),5);
      const first=await page.locator("#aiLabTotals tr").first().innerText();assert.match(first,language==="it"?/n\.d\./:/n\/a/);
      assert.equal(await page.locator("#aiLabResponse").isVisible(),false);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
      if(process.env.KOIN_SCREENSHOTS){fs.mkdirSync(process.env.KOIN_SCREENSHOTS,{recursive:true});await page.locator("#aiLabCard").screenshot({path:path.join(process.env.KOIN_SCREENSHOTS,`ai-${language}-${theme}-${width}.png`)})}
      const sample={caseId:"incomplete",summary:"Example AI text for this automated test.",observations:["The available figures are incomplete."],action:"Check the missing amount.",question:"What is the missing amount?"};
      await page.locator("#aiLabResponseInput").fill(copied);
      await page.locator("#aiLabShowResponse").click();
      assert.match(await page.locator("#aiLabResponseStatus").innerText(),language==="it"?/Hai incollato la richiesta/:/You pasted the request/);
      assert.equal(await page.locator("#aiLabResponse").isVisible(),false);
      await page.locator("#aiLabResponseInput").fill("Novembre è parziale.\nControlla l’importo mancante.");
      await page.locator("#aiLabShowResponse").click();
      assert.match(await page.locator("#aiLabResponse").innerText(),/Novembre è parziale/);
      await page.locator("#aiLabResponseInput").fill('```json\n'+JSON.stringify(sample)+'\n```');await page.locator("#aiLabShowResponse").click();
      assert.equal(await page.locator("#aiLabResponse").isVisible(),true);assert.match(await page.locator("#aiLabResponse").innerText(),/Example AI text/);
      assert.equal(await page.locator("#statsOverview, .statsOverview").innerText(),baseTotals);
      const attack={...sample,summary:'<img src=x onerror="window.aiXss=true">'};
      await page.locator("#aiLabResponseInput").fill(JSON.stringify(attack));await page.locator("#aiLabShowResponse").click();
      assert.equal(await page.locator("#aiLabResponse img").count(),0);assert.equal(await page.evaluate(()=>window.aiXss),undefined);
      for(const invalid of [{...sample,caseId:"regular"},{...sample,summary:"word ".repeat(181)},"{incomplete",""]){
        await page.locator("#aiLabResponseInput").fill(typeof invalid==="string"?invalid:JSON.stringify(invalid));await page.locator("#aiLabShowResponse").click();
        assert.equal(await page.locator("#aiLabResponse").isVisible(),false);assert.equal(await page.locator("#aiLabResponseStatus").getAttribute("class"),"status err");
      }
      await page.locator("#aiLabResponseInput").fill(JSON.stringify(sample));await page.locator("#aiLabShowResponse").click();
      await page.locator('[data-ai-case="regular"]').click();assert.equal(await page.locator("#aiLabResponse").isVisible(),false);assert.equal(await page.locator("#aiLabResponseInput").inputValue(),"");
      await page.evaluate(()=>document.execCommand=()=>false);await page.locator("#aiLabCopy").click();assert.equal(await page.locator("#aiLabPromptDetails").getAttribute("open"),"");
      await page.evaluate(()=>nekoHandleAndroidBack());assert.equal(await page.locator("#aiLabPanel").isVisible(),false);assert.equal(await page.locator("#stats").getAttribute("class"),"screen active");
      const after=await page.evaluate(()=>({storage:{...localStorage},moves:JSON.stringify(moves)}));assert.deepEqual(after,before);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
      scenarios+=14;await context.close();
    }
    console.log(`PASS: ${scenarios} AI trial browser scenarios, no external AI requests or changes to personal data.`);
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);process.exitCode=1;server.close()});
