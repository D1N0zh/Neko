const assert=require("node:assert/strict");
const test=require("node:test");
require("../app/src/main/assets/analysis-export.js");
require("../app/src/main/assets/koin-ai-demo.js");
require("../app/src/main/assets/koin-ai-analysis.js");
const {analyze,localPrompt,formatLocalAnswer}=KoinAIAnalysis;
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
test("null amounts, non-finite amounts and fractional cents never become zero income or expenses",()=>{
  const data=JSON.parse(JSON.stringify(KoinAIDemo[0]));
  data.moves=[null,undefined,"",Infinity,NaN,"1.001"].map(amount=>({date:"2026-09-10",amount,category:"Cibo"}));
  const r=analyze(data);assert.equal(r.issues.missingAmount,6);assert.equal(r.periods[0].expenses,0);assert.equal(r.periods[0].validRows,0);
});

test("local request describes verified trends or missing data without copying private fields or amounts",()=>{
  const data=structuredClone(KoinAIDemo[0]);
  Object.assign(data.moves[0],{id:"PRIVATE_ID",description:"PRIVATE_DESCRIPTION",note:"PRIVATE_NOTE",iban:"PRIVATE_IBAN",attachments:["PRIVATE_FILE"]});
  const regular=localPrompt(analyze(data),"it",value=>value);
  assert.match(regular,/Salute, Cibo/);
  assert.doesNotMatch(regular,/PRIVATE_|1917|2200/);
  const incomplete=localPrompt(analyze(KoinAIDemo[1]),"en",value=>value);
  assert.match(incomplete,/last month is incomplete/);
  assert.match(incomplete,/No income was recorded in the previous complete month/);
  assert.match(incomplete,/fill in the missing amount/);
  assert.doesNotMatch(incomplete,/935|885/);
});
test("model commentary hides reasoning and drops invented numerical output",()=>{
  assert.equal(formatLocalAnswer("<think>123</think> Controlla l’importo mancante."),"Controlla l’importo mancante.");
  assert.equal(formatLocalAnswer("Hai speso 999 euro."),"");
  assert.equal(formatLocalAnswer("<think>unfinished"),"");
});
