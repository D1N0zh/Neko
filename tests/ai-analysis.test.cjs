const assert=require("node:assert/strict");
const test=require("node:test");
require("../app/src/main/assets/analysis-export.js");
require("../app/src/main/assets/koin-ai-demo.js");
require("../app/src/main/assets/koin-ai-analysis.js");
const {analyze,prompt,parseResponse,parsePastedResponse}=KoinAIAnalysis;
const response=(caseId="regular")=>({caseId,summary:"I dati sono fittizi.",observations:["Tre mesi registrati."],action:"Controlla i dati.",question:""});
test("first trial reproduces all three independently verified monthly totals",()=>{
  const before=JSON.stringify(KoinAIDemo[0]),r=analyze(KoinAIDemo[0]);
  assert.deepEqual(r.periods.map(p=>[p.income,p.refunds,p.expenses,p.net]),[[220000,0,134700,85300],[220000,0,161200,58800],[220000,0,191700,28300]]);
  assert.deepEqual(r.periods.map(p=>p.categories.Cibo),[26000,29000,42000]);
  assert.deepEqual(r.periods.map(p=>p.categories.Shopping),[7000,6000,11000]);
  assert.equal(r.excluded,2);assert.equal(r.transfers,6);assert.equal(JSON.stringify(KoinAIDemo[0]),before);
});
test("incomplete trial separates unavailable, zero income, partial coverage and missing amounts",()=>{
  const r=analyze(KoinAIDemo[1]);
  assert.deepEqual(r.periods.map(p=>[p.income,p.refunds,p.expenses,p.net]),[[0,0,0,0],[180000,6000,109000,77000],[0,0,87000,-87000],[0,5000,93500,-88500]]);
  assert.equal(r.periods[0].status,"unavailable");assert.equal(r.periods[3].status,"partial");assert.equal(r.periods[3].missingAmounts,1);
  assert.deepEqual(r.issues,{missingAmount:1,invalidDate:1,missingCategory:1,invalidSplit:1,unlinkedRefund:1});
  assert.equal(r.periods[2].categories["Da classificare"],4000);assert.equal(r.periods[3].categories["Da classificare"],10000);
  assert.equal(r.periods[1].categories.Shopping,15000);assert.equal(r.periods[1].categories.Cibo,25000);
});
test("category shares always sum to gross expenses",()=>{
  for(const dataset of KoinAIDemo)for(const p of analyze(dataset).periods)assert.equal(Object.values(p.categories).reduce((a,b)=>a+b,0),p.expenses);
});
test("request whitelists aggregate data, excluding injected personal fields and identifiers",()=>{
  const data=JSON.parse(JSON.stringify(KoinAIDemo[0]));
  Object.assign(data.moves[0],{id:"PRIVATE_ID",description:"PRIVATE_DESCRIPTION",note:"PRIVATE_NOTE",iban:"PRIVATE_IBAN",attachments:["PRIVATE_FILE"],customName:"PRIVATE_NAME"});
  const r=analyze(data);r.moves=data.moves;r.bankAccount="PRIVATE_BANK";
  for(const language of ["it","en"]){const text=prompt(r,language);assert.doesNotMatch(text,/PRIVATE_/);assert.doesNotMatch(text,/sourceMoves|transactionId|refundOf/);assert.match(text,/180/)}
});
test("unavailable periods serialize as null, not zero; known refunds remain separate",()=>{
  const data=JSON.parse(prompt(analyze(KoinAIDemo[1])).split("\n\n")[1]);
  assert.equal(data.periods[0].incomeEUR,null);assert.equal(data.periods[0].grossExpensesEUR,null);
  assert.equal(data.periods[2].incomeEUR,"0.00");assert.equal(data.periods[3].refundsEUR,"50.00");assert.equal(data.periods[3].netRecordedFlowEUR,"-885.00");
});
test("null amounts, non-finite amounts and fractional cents never become zero income or expenses",()=>{
  const data=JSON.parse(JSON.stringify(KoinAIDemo[0]));
  data.moves=[null,undefined,"",Infinity,NaN,"1.001"].map(amount=>({date:"2026-09-10",amount,category:"Cibo"}));
  const r=analyze(data);assert.equal(r.issues.missingAmount,6);assert.equal(r.periods[0].expenses,0);assert.equal(r.periods[0].validRows,0);
});
test("accepts requested JSON with optional code fences",()=>{
  const data=response();assert.deepEqual(parseResponse(JSON.stringify(data),"regular"),{summary:data.summary,observations:data.observations,action:data.action,question:data.question});
  assert.doesNotThrow(()=>parseResponse('```json\n'+JSON.stringify(data)+'\n```',"regular"));
});
for(const [name,mutate] of Object.entries({
  "too many observations":r=>r.observations=["a","b","c","d"],
  "missing summary":r=>delete r.summary,
  "extra totals":r=>r.totals={income:999},
  "wrong field type":r=>r.action=42,
  "empty action":r=>r.action="  ",
  "non-array observations":r=>r.observations={a:"b"}
}))test(`rejects ${name}`,()=>{const r=response();mutate(r);assert.throws(()=>parseResponse(JSON.stringify(r),"regular"),/ai_response_invalid/)});
test("rejects malformed, oversized and overlong answers",()=>{
  assert.throws(()=>parseResponse("not JSON","regular"),/ai_response_invalid/);
  assert.throws(()=>parseResponse("x".repeat(12001),"regular"),/ai_response_invalid/);
  const r=response();r.summary="word ".repeat(181);assert.throws(()=>parseResponse(JSON.stringify(r),"regular"),/ai_response_long/);
});
test("rejects an answer copied for a different demo case",()=>{
  assert.throws(()=>parseResponse(JSON.stringify(response("incomplete")),"regular"),/ai_response_case/);
});
test("accepts a short Gemini message copied as plain text",()=>{
  const text="Novembre è ancora incompleto.\n\nCompleta gli importi mancanti.";
  assert.deepEqual(parsePastedResponse(text,"incomplete"),{text});
  assert.throws(()=>parsePastedResponse("parola ".repeat(181),"incomplete"),/ai_response_long/);
  assert.throws(()=>parsePastedResponse("   ","incomplete"),/ai_response_empty/);
});
test("identifies copied requests even after switching cases or languages",()=>{
  for(const language of ["it","en"]){
    const request=prompt(analyze(KoinAIDemo[0]),language);
    for(const text of [request,request.slice(request.indexOf("\n")+1),request.split("\n\n")[1]]){
      assert.throws(()=>parsePastedResponse(text,"incomplete"),/ai_response_request/);
    }
  }
});
test("accepts old structured answers wrapped in a Gemini message",()=>{
  const raw="Ecco la risposta.\n\n```json\n"+JSON.stringify(response())+"\n```";
  assert.deepEqual(parsePastedResponse(raw,"regular"),{structured:parseResponse(JSON.stringify(response()),"regular")});
  assert.throws(()=>parsePastedResponse(raw,"incomplete"),/ai_response_case/);
});
