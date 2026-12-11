const assert=require("node:assert/strict");
const test=require("node:test");
require("../app/src/main/assets/koin-data.js");
require("../app/src/main/assets/koin-movements.js");
const {createStore,validate,journalKey,fields}=globalThis.KoinData;
const move=(overrides={})=>({id:"test-1",date:"29/02/2024",valueDate:"29/02/2024",amount:-10.30,description:"Spesa personale",category:"Cibo",note:"Nota privata",excludeStats:false,...overrides});
const backup=()=>({version:11,moves:[move()],customCats:["Categoria personale"],categoryStyles:{"Categoria personale":{icon:"★",color:"#112233"}},rules:{NEGOZIO:"Categoria personale"},budgets:{Cibo:200},recurringPrefs:{example:"confirmed"}});
function memory(){
  const map=new Map();let calls=0,failure=Infinity,persistent=false;
  return {getItem:key=>map.get(key)??null,setItem(key,value){if(++calls>=failure&&(persistent||calls===failure))throw new Error("disk full");map.set(key,String(value))},removeItem(key){if(++calls>=failure&&(persistent||calls===failure))throw new Error("disk full");map.delete(key)},failAt(n,forever=false){calls=0;failure=n;persistent=forever},healthy(){failure=Infinity;calls=0},entries:()=>Object.fromEntries(map)};
}
test("v11 round trip preserves personal names, icons, notes, splits and unknown metadata",()=>{
  const storage=memory(),store=createStore(storage),data=backup();
  data.moves[0].splitParts=[{category:"Cibo",amount:3.10},{category:"Categoria personale",amount:7.20}];
  data.moves[0].bankMetadata={reference:"PRIVATE"};
  store.save(data,"2024-02");assert.deepEqual(store.load(),validate(data));
  assert.equal(storage.getItem("micio_v8_month"),"2024-02");assert.equal(storage.getItem(journalKey),null);
});
test("older backup without optional fields gets independent defaults",()=>{
  const a=validate({moves:[move()]}),b=validate({moves:[]});
  a.homeOrder.reverse();assert.notDeepEqual(a.homeOrder,b.homeOrder);
  assert.deepEqual(b.customCats,[]);assert.equal(b.homePrefs.summary,true);
});
for(const [name,change] of Object.entries({
  "future version":d=>d.version=12,
  "wrong rules type":d=>d.rules=[],
  "wrong category list":d=>d.customCats=[null],
  "wrong recurring preference":d=>d.recurringPrefs={x:[]},
  "wrong style":d=>d.categoryStyles={Cibo:null},
  "wrong home preference":d=>d.homePrefs={summary:"yes"},
  "negative budget":d=>d.budgets={Cibo:-1},
  "missing description":d=>delete d.moves[0].description,
  "invalid day":d=>d.moves[0].date="31/02/2024",
  "invalid leap day":d=>d.moves[0].date="29/02/2025",
  "non-numeric amount":d=>d.moves[0].amount="10.30",
  "fractional cent":d=>d.moves[0].amount=-10.301,
  "duplicate ID":d=>d.moves.push(move()),
  "wrong split total":d=>d.moves[0].splitParts=[{category:"Cibo",amount:3},{category:"Auto",amount:7}],
  "duplicate split category":d=>d.moves[0].splitParts=[{category:"Cibo",amount:3.10},{category:"Cibo",amount:7.20}],
  "income split":d=>{d.moves[0].amount=10.30;d.moves[0].splitParts=[{category:"Cibo",amount:3.10},{category:"Auto",amount:7.20}]},
}))test(`rejects ${name} without modifying storage`,()=>{
  const storage=memory(),store=createStore(storage);store.save(backup());const before=storage.entries(),bad=backup();change(bad);
  assert.throws(()=>store.save(bad));assert.deepEqual(storage.entries(),before);
});
test("every failed write or commit rolls back the entire archive including selected month",()=>{
  const operations=Object.keys(fields).length+2;
  for(let n=1;n<=operations+1;n++){
    const storage=memory(),store=createStore(storage);store.save(backup(),"2024-02");const before=storage.entries();
    const changed=backup();changed.moves[0].note="CHANGED";changed.rules={NEW:"Auto"};
    storage.failAt(n);assert.throws(()=>store.save(changed,"2026-12"));
    assert.deepEqual(storage.entries(),before,`failure at operation ${n}`);
  }
});
test("interrupted saves recover on restart even when rollback could not finish",()=>{
  for(let n=2;n<=Object.keys(fields).length+3;n++){
    const storage=memory(),store=createStore(storage);store.save(backup(),"2024-02");const before=storage.entries();
    storage.failAt(n,true);const changed=backup();changed.moves[0].description="CHANGED";
    assert.throws(()=>store.save(changed,"2026-12"));storage.healthy();
    assert.deepEqual(createStore(storage).load(),validate(backup()));assert.deepEqual(storage.entries(),before);
  }
});
test("malformed stored JSON is preserved for recovery rather than silently replaced",()=>{
  const storage=memory();storage.setItem("micio_v5_moves","{broken JSON");const store=createStore(storage);
  assert.throws(()=>store.load());assert.equal(store.raw().micio_v5_moves,"{broken JSON");
});
test("bad journal blocks recovery without deleting data",()=>{
  const storage=memory();storage.setItem("micio_v5_moves","[]");storage.setItem(journalKey,'{"unexpected":"entry"}');const before=storage.entries();
  assert.throws(()=>createStore(storage).load());assert.deepEqual(storage.entries(),before);
});
test("monthly sums use integer cents, including small repeated amounts",()=>{
  assert.deepEqual(KoinMovements.totals([{amount:.10},{amount:.20},{amount:-.10},{amount:-.20}]),{income:.30,expense:.30,saving:0});
  assert.equal(KoinMovements.totals(Array.from({length:10000},()=>({amount:-.01}))).expense,100);
});
test("split validation never silently drops an invalid part",()=>{
  const m=move({splitParts:[{category:"Cibo",amount:3.10},{category:"Auto",amount:7.20}]});
  assert.equal(KoinMovements.validSplitParts(m,["Cibo","Auto"]).length,2);
  m.splitParts.push({category:"Missing",amount:2});assert.equal(KoinMovements.validSplitParts(m,["Cibo","Auto"]),null);
});
