const assert = require("node:assert/strict");
const test = require("node:test");
require("../app/src/main/assets/analysis-export.js");
require("../app/src/main/assets/koin-spending-analysis.js");
const { compare } = KoinSpendingAnalysis;

function movement(amount, category, day = "08") {
  return { date: day + "/11/2026", amount, category };
}
const unsplit = movement => [movement];

test("isolates the health purchase and puts the sustained food increase first", () => {
  const current = [movement(-250,"Salute"), movement(-30,"Salute"), movement(-140,"Cibo"), movement(-140,"Cibo"), movement(-140,"Cibo"), movement(-80,"Divertimento"), movement(-80,"Divertimento"), movement(-1057,"Altro")];
  const previous = [movement(-30,"Salute"), movement(-290,"Cibo"), movement(-90,"Divertimento"), movement(-1202,"Altro")];
  const earlier = [movement(-20,"Salute"), movement(-260,"Cibo"), movement(-80,"Divertimento"), movement(-987,"Altro")];
  const report = compare(current, previous, earlier, unsplit);
  assert.equal(report.currentTotal,191700);
  assert.equal(report.delta,30500);
  assert.deepEqual(report.drivers.map(item=>[item.category,item.change]),[["Salute",25000],["Cibo",13000],["Divertimento",7000]]);
  assert.equal(report.counterweight.change,-14500);
  assert.equal(report.impact.cents,25000);
  assert.equal(report.impact.remainingDelta,5500);
  assert.equal(report.impact.share,250/1917);
  assert.equal(report.priority.category,"Cibo");
  assert.deepEqual([report.trend.first,report.trend.before,report.trend.now],[26000,29000,42000]);
});

test("keeps splits in cents and only removes the share assigned to the driving category", () => {
  const purchase = movement(-30.30,"Cibo");
  const report = compare([purchase], [movement(-3,"Cibo"),movement(-7,"Auto")], [], move =>
    move === purchase ? [{amount:-10.10,category:"Cibo",_splitPart:true},{amount:-20.20,category:"Auto",_splitPart:true}] : [move]
  );
  assert.equal(report.currentTotal,3030);
  assert.equal(report.delta,2030);
  assert.equal(report.impact.cents,2020);
  assert.equal(report.impact.remainingDelta,10);
  assert.equal(report.impact.split,true);
});

test("applies the same day cutoff and distinguishes missing records from zero expenses", () => {
  const current = [movement(-20,"Cibo","08"),movement(-900,"Casa","22")];
  const previous = [movement(100,"Rimborsi","04"),movement(-80,"Auto","20")];
  const report = compare(current,previous,[],unsplit,12);
  assert.equal(report.delta,2000);
  assert.equal(report.previousTotal,0);
  assert.equal(compare(current,[],[],unsplit,12).delta,null);
  assert.equal(compare([],previous,[],unsplit,12).delta,null);
});

test("explains reductions and suppresses a purchase what-if when spending fell", () => {
  const report = compare([movement(-30,"Cibo")], [movement(-60,"Cibo"),movement(-12,"Auto")], [], unsplit);
  assert.equal(report.delta,-4200);
  assert.deepEqual(report.drivers.map(item=>item.change),[-3000,-1200]);
  assert.equal(report.impact,undefined);
});
