// Run with Playwright available locally, or set KOIN_PLAYWRIGHT_MODULE to its path.
const assert=require("node:assert/strict");
const http=require("node:http");
const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require(process.env.KOIN_PLAYWRIGHT_MODULE||"playwright");
const assets=path.resolve(__dirname,"../app/src/main/assets");
const fixture=()=>({version:11,moves:[{id:"fixture-1",date:"11/12/2026",valueDate:"11/12/2026",amount:-10.30,description:"Spesa personale",category:"Cibo",note:"Nota privata",excludeStats:false,splitParts:[{category:"Cibo",amount:3.10},{category:"Categoria personale",amount:7.20}]}],customCats:["Categoria personale"],categoryStyles:{"Categoria personale":{icon:"★",color:"#112233"}},budgets:{Cibo:200},rules:{PERSONALE:"Categoria personale"},recurringPrefs:{example:"confirmed"}});
const server=http.createServer((req,res)=>{
  const file=path.resolve(assets,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));
  if(!file.startsWith(assets+path.sep)){res.writeHead(403).end();return}
  fs.readFile(file,(error,body)=>{if(error){res.writeHead(404).end();return}res.setHeader("Content-Type",({".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png"})[path.extname(file)]||"application/octet-stream");res.end(body)});
});
const upload=async(page,data)=>{await page.locator("#importBackup").setInputFiles({name:"backup.json",mimeType:"application/json",buffer:Buffer.from(typeof data==="string"?data:JSON.stringify(data))});await page.waitForFunction(()=>document.getElementById("importBackup").value==="")};
(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const url=`http://127.0.0.1:${server.address().port}/index.html`,browser=await chromium.launch({headless:true});let checks=0;
  try{
    for(const language of ["it","en"])for(const theme of ["light","dark"]){
      const context=await browser.newContext({viewport:{width:390,height:844},locale:language});
      await context.addInitScript(({language,theme})=>{if(!localStorage.getItem("neko_language"))localStorage.setItem("neko_language",language);if(!localStorage.getItem("neko_theme"))localStorage.setItem("neko_theme",theme)},{language,theme});
      const page=await context.newPage(),errors=[];page.setDefaultTimeout(12000);console.log(`Checking ${language}/${theme}`);page.on("pageerror",error=>errors.push(error.message));
      await page.goto(url);await page.waitForFunction(()=>!document.body.classList.contains("home-loading"));
      assert.equal(await page.locator("#koinDataError").count(),0);
      const financialChecks=await page.evaluate(()=>{
        const manual={date:"11/12/2026",amount:-20,description:"Spesa manuale",source:"manual"};
        const imports=[{date:"12/12/2026",amount:-20,description:"Merchant A",source:"pdf",transactionId:"ref-a"},{date:"12/12/2026",amount:-20,description:"Merchant B",source:"pdf",transactionId:"ref-b"}];
        const dedup=detectImportedDuplicates(imports,[manual]);
        const month=nowMonthKey();
        const recurring=[-2,-1,0].map((delta,index)=>{const [year,value]=shiftMonth(month,delta).split("-");return {id:`rec-${index}`,date:`10/${value}/${year}`,amount:-15.99,category:"Divertimento",description:"NETFLIX"}});
        const full=buildRecurringCandidate(recurring),short=buildRecurringCandidate(recurring.slice(1));
        const gap=buildRecurringCandidate([recurring[0],recurring[2]]);
        const variable=buildRecurringCandidate(recurring.map((m,i)=>({...m,amount:i===2?-100:m.amount})));
        const savedMoves=moves;
        let excluded;
        try{moves=recurring.map(m=>({...m,excludeStats:true}));excluded=recurringCandidates().length}finally{moves=savedMoves}
        return {ignored:dedup.ignored,accepted:dedup.accepted.length,recurringCount:full?.count,short,gap,variable,excluded};
      });
      assert.deepEqual(financialChecks,{ignored:1,accepted:1,recurringCount:3,short:null,gap:null,variable:null,excluded:0});checks+=2;
      await page.evaluate(()=>{go("settings");openSettingsPage("settingsDataPage")});
      // Input files work even when hidden, independent of the OS file chooser.
      await upload(page,fixture());await page.waitForFunction(()=>moves.length===1).catch(async error=>{throw new Error((await page.locator("#backupStatus").textContent())+"; "+errors.join("; "),{cause:error})});
      assert.equal(await page.evaluate(()=>moves[0].note),"Nota privata");
      assert.deepEqual(await page.evaluate(()=>monthTotals("2026-12").expense),10.30);
      assert.equal(await page.evaluate(()=>categoryStyles["Categoria personale"].icon),"★");
      assert.equal(await page.evaluate(()=>rules.PERSONALE),"Categoria personale");
      const exported=page.waitForEvent("download");await page.locator("#exportBackup").click();
      const exportedFile=await exported,exportedData=JSON.parse(fs.readFileSync(await exportedFile.path(),"utf8"));
      assert.deepEqual(exportedData.moves,fixture().moves);assert.equal(exportedData.version,11);checks++;
      const before=await page.evaluate(()=>JSON.stringify({...backupData(),exportedAt:null}));
      const bad=fixture();bad.moves[0].amount="bad";
      for(const invalid of [bad,"{broken JSON",{moves:[],rules:[]}]){
        await upload(page,invalid);assert.equal(await page.evaluate(()=>JSON.stringify({...backupData(),exportedAt:null})),before);
        assert.match(await page.locator("#backupStatus").textContent(),language==="it"?/Backup non valido/:/Invalid backup/);checks++;
      }
      await page.evaluate(()=>{
        const original=Storage.prototype.setItem;let failed=false;
        window.restoreStorage=()=>Storage.prototype.setItem=original;
        Storage.prototype.setItem=function(key,value){if(!failed&&key==="micio_v5_rules"){failed=true;throw new DOMException("full","QuotaExceededError")}return original.call(this,key,value)};
      });
      const replacement=fixture();replacement.moves[0].note="Must not be applied";await upload(page,replacement);
      assert.equal(await page.evaluate(()=>JSON.stringify({...backupData(),exportedAt:null})),before);
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("micio_v5_moves"))[0].note),"Nota privata");
      await page.evaluate(()=>restoreStorage());checks++;
      // An undo from the previous archive must not overwrite a successful restore.
      await page.evaluate(()=>offerMovementUndo("test",{moves:[],rules:{}}));
      await upload(page,fixture());assert.equal(await page.evaluate(()=>pendingUndo),null);
      await page.evaluate(()=>restoreLastMovementAction());assert.equal(await page.evaluate(()=>moves.length),1);
      // Reload exercises the actual persistent keys and the application startup path.
      await page.reload();await page.waitForFunction(()=>!document.body.classList.contains("home-loading"));
      assert.equal(await page.evaluate(()=>moves[0].note),"Nota privata");
      await page.locator("#addTop").click();await page.locator("#addManualAction").click();
      await page.locator("#mamount").fill("12.34");await page.locator("#mdesc").fill("Movimento di prova");await page.locator("#mdate + .koinPickerField").click();await page.locator("#koinPicker .koinCalendarDay").filter({hasText:/^11$/}).click();
      await page.evaluate(()=>onNekoKeyboardVisibilityChanged(true));await page.setViewportSize({width:390,height:460});
      assert.equal(await page.locator(".bottom").isVisible(),false);assert.equal(await page.locator("#mdesc").inputValue(),"Movimento di prova");
      await page.evaluate(()=>onNekoKeyboardVisibilityChanged(false));await page.setViewportSize({width:390,height:844});
      assert.equal(await page.locator(".bottom").isVisible(),true);
      // Fail a write after movements were written: both persistent and visible data must roll back.
      await page.evaluate(()=>{
        const original=Storage.prototype.setItem;let failed=false;
        window.restoreStorage=()=>Storage.prototype.setItem=original;
        Storage.prototype.setItem=function(key,value){if(!failed&&key==="micio_v5_rules"){failed=true;throw new DOMException("full","QuotaExceededError")}return original.call(this,key,value)};
      });
      await page.locator('#manualForm button[type="submit"]').click();
      assert.equal(await page.evaluate(()=>moves.length),1);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("micio_v5_moves")).length),1);
      await page.locator("#koinDataError .secondary").click();await page.evaluate(()=>restoreStorage());
      await page.locator('#manualForm button[type="submit"]').click();await page.waitForFunction(()=>moves.length===2);
      assert.equal(await page.evaluate(()=>moves[1].amount),-12.34);
      assert.deepEqual(errors,[]);
      if(process.env.KOIN_SCREENSHOTS){fs.mkdirSync(process.env.KOIN_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.KOIN_SCREENSHOTS,`${language}-${theme}.png`)})}
      checks+=8;await context.close();
    }
    // Startup recovery must preserve broken source and allow exporting it without a working app state.
    for(const language of ["it","en"]){
      const context=await browser.newContext();await context.addInitScript(language=>{localStorage.setItem("neko_language",language);localStorage.setItem("micio_v5_moves","{broken JSON")},language);
      const page=await context.newPage();await page.goto(url);await page.locator("#koinDataError").waitFor();
      assert.equal(await page.evaluate(()=>localStorage.getItem("micio_v5_moves")),"{broken JSON");
      const download=page.waitForEvent("download");await page.locator("#koinDataError .primary").click();const file=await download;
      const raw=JSON.parse(fs.readFileSync(await file.path(),"utf8"));assert.equal(raw.storage.micio_v5_moves,"{broken JSON");checks++;
      await context.close();
    }
    console.log(`PASS: ${checks} browser checks (IT/EN, light/dark, backup, rollback, persistence, keyboard, raw recovery export)`);
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);process.exitCode=1;server.close()});
