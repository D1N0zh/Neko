(function(root){
  "use strict";
  const cents=value=>Math.round(Number(value)*100);
  function validSplitParts(m,categories){
    if(!m||m.amount>=0||!Array.isArray(m.splitParts)||m.splitParts.length<2)return null;
    if(m.splitParts.some(p=>!p||!categories.includes(p.category)||!Number.isFinite(Number(p.amount))||Number(p.amount)<=0))return null;
    const parts=m.splitParts.map(p=>({category:p.category,amount:cents(p.amount)/100}));
    return parts.reduce((s,p)=>s+cents(p.amount),0)===cents(Math.abs(m.amount))?parts:null;
  }
  function totals(entries){
    let income=0,expense=0;
    for(const m of entries){if(m.amount>0)income+=cents(m.amount);else expense+=Math.abs(cents(m.amount))}
    return {income:income/100,expense:expense/100,saving:(income-expense)/100};
  }
  root.KoinMovements={validSplitParts,totals};
})(globalThis);
