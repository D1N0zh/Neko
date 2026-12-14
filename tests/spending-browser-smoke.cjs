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
  const browser=await chromium.launch({headless:true}),url="http://127.0.0.1:"+server.address().port+"/index.html";
  try{
    for(const language of ["it","en"])for(const theme of ["light","dark"]){
      const context=await browser.newContext({viewport:{width:360,height:844},locale:language});
      const page=await context.newPage(),errors=[],external=[];
      page.on("pageerror",error=>errors.push(error.message));
      page.on("request",request=>{if(new URL(request.url()).origin!==new URL(url).origin)external.push(request.url());});
      await page.clock.install({time:new Date(2026,11,14,12)});
      await context.addInitScript(({language,theme})=>{
        localStorage.setItem("neko_language",language);
        localStorage.setItem("neko_theme",theme);
        localStorage.setItem("micio_v8_month","2026-11");
        localStorage.setItem("micio_v11_calendar_month","2026-12");
        const rows=[
          ["09",20,"Salute"],["09",260,"Cibo"],["09",80,"Divertimento"],["09",987,"Altro"],
          ["10",30,"Salute"],["10",290,"Cibo"],["10",90,"Divertimento"],["10",1202,"Altro"],
          ["11",250,"Salute","Visita"],["11",30,"Salute"],["11",140,"Cibo"],["11",140,"Cibo"],["11",140,"Cibo"],["11",80,"Divertimento"],["11",80,"Divertimento"],["11",1057,"Altro"],
          ["11",999,"Trasferimenti"],["11",700,"Salute","Escluso",true],["11",-91,"Rimborsi"],
          ["12",40,"Cibo"],["12",90,"Auto","Dopo il cutoff",false,"22"]
        ];
        const moves=rows.map(([month,amount,category,description,excludeStats,day="08"],index)=>({id:"test-"+index,date:day+"/"+month+"/2026",amount:-amount,category,description:description||category,excludeStats:!!excludeStats}));
        localStorage.setItem("micio_v5_moves",JSON.stringify(moves));
      },{language,theme});
      await page.goto(url);
      await page.waitForFunction(()=>!document.body.classList.contains("home-loading"));
      await page.locator('.nav button[data-screen="stats"]').click();
      const before=await page.evaluate(()=>localStorage.getItem("micio_v5_moves"));
      const toggle=page.locator("#openSpendingAnalysis"),panel=page.locator("#spendingAnalysisPanel");
      await toggle.click();
      const content=await panel.innerText();
      assert.match(content,/305[.,]00/);
      assert.match(content,/250[.,]00/);
      assert.match(content,/55[.,]00/);
      assert.match(content,/13(?:[.,]0)?\s?%/);
      assert.doesNotMatch(content,/999[.,]00|700[.,]00|347 MB/);
      assert.match(await panel.locator(".spendPriority p").innerText(),language==="it"?/Cibo.*260.*290.*420/:/Food.*260.*290.*420/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
      if(process.env.KOIN_SCREENSHOTS){
        fs.mkdirSync(process.env.KOIN_SCREENSHOTS,{recursive:true});
        await page.locator(".spendingAnalysisCard").screenshot({path:path.join(process.env.KOIN_SCREENSHOTS,"spending-"+language+"-"+theme+".png")});
      }
      await panel.getByRole("button",{name:language==="it"?"Vedi movimento":"View transaction"}).click();
      assert.equal(await page.locator("#editModal").isVisible(),true);
      assert.equal(await page.evaluate(()=>selected),"test-8");
      await page.evaluate(()=>nekoHandleAndroidBack());
      await panel.getByRole("button",{name:language==="it"?"Vedi categoria":"View category"}).click();
      assert.equal(await page.locator("#statsCategoryDetail").isVisible(),true);
      assert.equal(await page.evaluate(()=>currentStatsCategory),"Cibo");
      await page.evaluate(()=>nekoHandleAndroidBack());
      assert.equal(await panel.isVisible(),true);
      await page.locator("#nextMonth").click();
      await panel.getByText(language==="it"?"Mese in corso. Confronto fino al giorno 14 di ciascun mese.":"Month in progress. Comparison through day 14 of each month.").waitFor();
      assert.match(await panel.locator(".spendSummary").innerText(),/40[.,]00/);
      await page.locator("#nextMonth").click();
      await panel.getByText(language==="it"?"L’analisi sarà disponibile quando inizierà il mese.":"Analysis will be available once this month begins.").waitFor();
      assert.equal(await page.evaluate(()=>localStorage.getItem("micio_v5_moves")),before);
      assert.deepEqual(errors,[]);
      assert.deepEqual(external,[]);
      await context.close();
    }
    console.log("PASS: spending analysis, movement/category detail, matched dates, and no external requests in both themes and languages.");
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
