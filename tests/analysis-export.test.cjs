const assert = require("node:assert/strict");
const test = require("node:test");
require("../app/src/main/assets/analysis-export.js");
const {makeCsv,lastMonths}=globalThis.KoinAnalysisExport;

test("month presets clamp to the final day of shorter months",()=>{
  assert.deepEqual(lastMonths(1,new Date(2024,2,31)),{from:"2024-02-29",to:"2024-03-31"});
  assert.deepEqual(lastMonths(2,new Date(2026,0,9)),{from:"2025-11-09",to:"2026-01-09"});
  assert.deepEqual(lastMonths(3,new Date(2026,0,9)),{from:"2025-10-09",to:"2026-01-09"});
});
test("includes both boundaries once, sorts and exports no sensitive source fields",()=>{
  const move=(date,amount,category)=>({date,amount,category,description:"PRIVATE",note:"PRIVATE",iban:"PRIVATE",attachments:["PRIVATE"]});
  const data=makeCsv([
    move("31/12/2026",-242,"Auto"),move("1/10/2026",1500,"Stipendio"),
    move("2026-11-17",-44,'Alimentari; "test"'),move("15/11/2026",-50,"Trasferimenti"),
    move("2026-09-30",123,"Prima"),move("2027-01-01",123,"Dopo"),
    move("31/11/2026",5,"Non valida"),move("2026-11-01",null,"Non numerico"),
  ],"2026-10-01","2026-12-31",m=>m.amount===-44?[{category:"Casa",amount:20},{category:"Auto",amount:24}]:null);
  assert.equal(data.count,4);
  assert.match(data.csv,/"2026-10-01";"1500.00";"Stipendio";"Entrata"/);
  assert.match(data.csv,/"2026-11-15";"-50.00";"Trasferimenti";"Trasferimento"/);
  assert.match(data.csv,/"Alimentari; ""test""";"Uscita";"No";"Casa: 20.00 \| Auto: 24.00"/);
  assert.match(data.csv,/"2026-12-31";"-242.00"/);
  assert.doesNotMatch(data.csv,/PRIVATE|Non valida|Non numerico|Prima|Dopo/);
});
test("rejects inverted and incomplete ranges, allows a single day",()=>{
  assert.throws(()=>makeCsv([],"2026-05-01","2026-04-30"),RangeError);
  assert.throws(()=>makeCsv([],"","2026-04-30"),RangeError);
  assert.equal(makeCsv([],"2026-04-30","2026-04-30").count,0);
});
test("neutralizes spreadsheet formulas only in text fields",()=>{
  const {csv}=makeCsv([{date:"1/1/2026",amount:-5,category:" =1+1"}],"2026-01-01","2026-01-01");
  assert.match(csv,/"-5.00";"' =1\+1"/);
});
