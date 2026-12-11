(function(root){
  "use strict";
  // Keep the existing on-device keys and backup v11 format compatible.
  const fields={moves:["micio_v5_moves",[]],rules:["micio_v5_rules",{}],customCats:["micio_v7_customcats",[]],renamedCats:["micio_v7_renamedcats",{}],deletedCats:["micio_v7_deletedcats",[]],budgets:["micio_v8_budgets",{}],categoryStyles:["micio_v9_catstyles",{}],recurringPrefs:["micio_v9_recurring",{}],categoryOrder:["micio_v91_catorder",[]],homePrefs:["micio_v91_homeprefs",{summary:true,compare:true,budget:true,topcats:true,latest:true}],homeOrder:["micio_v92_homeorder",["summary","compare","budget","topcats","latest"]],statsCategoryOrder:["micio_v93_statsorder",[]],importedPdfFingerprints:["micio_v11_imported_pdfs",[]]};
  const journalKey="koin_pending_save_v1",monthKey="micio_v8_month";
  const keys=[...Object.values(fields).map(([key])=>key),monthKey];
  const clone=value=>JSON.parse(JSON.stringify(value));
  const record=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
  const text=value=>typeof value==="string";
  function invalid(){throw new Error("invalid_backup")}
  function cents(value){return Math.round(value*100)}
  function money(value){return typeof value==="number"&&Number.isFinite(value)&&Number.isSafeInteger(cents(value))&&Math.abs(value*100-cents(value))<.00001}
  function date(value){
    const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value||"");
    if(!m)return false;
    const d=new Date(+m[3],+m[2]-1,+m[1]);
    return d.getFullYear()===+m[3]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[1];
  }
  function validate(input){
    if(!record(input)||!Array.isArray(input.moves))invalid();
    if(input.version!==undefined&&(!Number.isInteger(input.version)||input.version<1||input.version>11))invalid();
    const result=clone(input),ids=new Set();
    for(const [name,[,fallback]] of Object.entries(fields)){
      if(result[name]===undefined)result[name]=clone(fallback);
      if(Array.isArray(fallback)?!Array.isArray(result[name]):!record(result[name]))invalid();
    }
    for(const m of result.moves){
      if(!record(m)||!text(m.id)||!m.id||ids.has(m.id)||!date(m.date)||!money(m.amount)||!text(m.description)||!text(m.category)||!m.category)invalid();
      ids.add(m.id);
      if(m.valueDate!==undefined&&!date(m.valueDate))invalid();
      for(const field of ["note","customName"])if(m[field]!==undefined&&!text(m[field]))invalid();
      if(m.excludeStats!==undefined&&typeof m.excludeStats!=="boolean")invalid();
      if(m.splitParts!==undefined){
        if(m.amount>=0||!Array.isArray(m.splitParts)||m.splitParts.length<2)invalid();
        const categories=new Set();let total=0;
        for(const p of m.splitParts){
          if(!record(p)||!text(p.category)||!p.category||categories.has(p.category)||!money(p.amount)||p.amount<=0)invalid();
          categories.add(p.category);total+=cents(p.amount);
        }
        if(total!==cents(Math.abs(m.amount)))invalid();
      }
    }
    for(const name of ["customCats","deletedCats","categoryOrder","homeOrder","statsCategoryOrder","importedPdfFingerprints"])if(result[name].some(v=>!text(v)))invalid();
    for(const name of ["rules","renamedCats"])if(Object.values(result[name]).some(v=>!text(v)))invalid();
    if(Object.values(result.budgets).some(v=>typeof v!=="number"||!Number.isFinite(v)||v<=0))invalid();
    if(Object.values(result.homePrefs).some(v=>typeof v!=="boolean"))invalid();
    if(Object.values(result.recurringPrefs).some(v=>!["confirmed","ignored",true,false].includes(v)))invalid();
    if(Object.values(result.categoryStyles).some(v=>!record(v)||(v.icon!==undefined&&!text(v.icon))||(v.color!==undefined&&!text(v.color))))invalid();
    return result;
  }
  function createStore(storage){
    function snapshot(){return Object.fromEntries(keys.map(key=>[key,storage.getItem(key)]))}
    function restore(before){for(const key of keys){if(before[key]===null)storage.removeItem(key);else storage.setItem(key,before[key])}}
    function recover(){
      const raw=storage.getItem(journalKey);if(raw===null)return false;
      const before=JSON.parse(raw);
      if(!record(before)||keys.some(key=>before[key]!==null&&!text(before[key])))throw new Error("storage_recovery_failed");
      restore(before);storage.removeItem(journalKey);return true;
    }
    function load(){
      recover();const data={version:11};
      for(const [name,[key,fallback]] of Object.entries(fields)){
        const raw=storage.getItem(key);data[name]=raw===null?clone(fallback):JSON.parse(raw);
      }
      return validate(data);
    }
    function save(input,selectedMonth){
      const data=validate(input);recover();
      // Prepare every value before writing. The undo journal survives process termination.
      const writes=Object.entries(fields).map(([name,[key]])=>[key,JSON.stringify(data[name])]);
      if(selectedMonth)writes.push([monthKey,selectedMonth]);
      const before=snapshot();storage.setItem(journalKey,JSON.stringify(before));
      try{
        for(const [key,value] of writes)storage.setItem(key,value);
        storage.removeItem(journalKey);
      }catch(error){
        // A failed rollback keeps the journal for recovery at the next launch.
        try{restore(before);storage.removeItem(journalKey)}catch(rollbackError){throw new Error("storage_recovery_failed",{cause:rollbackError})}
        throw new Error("storage_save_failed",{cause:error});
      }
      return data;
    }
    return {load,save,recover,raw:()=>({...snapshot(),[journalKey]:storage.getItem(journalKey)})};
  }
  root.KoinData={validate,createStore,fields,journalKey};
})(globalThis);
