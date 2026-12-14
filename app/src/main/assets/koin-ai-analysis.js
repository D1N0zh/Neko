(function(root){
  "use strict";
  function cents(value){
    if((typeof value!=="number"&&typeof value!=="string")||!String(value).trim()||!/^[-+]?\d+(?:\.\d{1,2})?$/.test(String(value)))return null;
    const result=Math.round(Number(value)*100);
    return Number.isSafeInteger(result)?result:null;
  }
  function analyze(dataset){
    const issues={missingAmount:0,invalidDate:0,missingCategory:0,invalidSplit:0,unlinkedRefund:0};
    const periods=dataset.periods.map(p=>({...p,income:0,refunds:0,expenses:0,net:0,categories:Object.create(null),validRows:0,missingAmounts:0}));
    let excluded=0,transfers=0;
    for(const move of dataset.moves){
      if(move.excludeStats){excluded++;continue}
      if(move.kind==="transfer"||move.category==="Trasferimenti"){transfers++;continue}
      const date=KoinAnalysisExport.dateKey(move.date);
      if(!date){issues.invalidDate++;continue}
      const period=periods.find(p=>p.status!=="unavailable"&&date>=p.from&&date<=p.to);
      if(!period)continue;
      const amount=cents(move.amount);
      if(amount===null){issues.missingAmount++;period.missingAmounts++;continue}
      period.validRows++;
      if(amount>=0){
        if(move.kind==="refund"||move.category==="Rimborsi"){
          period.refunds+=amount;
          if(!move.refundOf)issues.unlinkedRefund++;
        }else period.income+=amount;
        continue;
      }
      period.expenses-=amount;
      let parts=[{category:move.category||"Da classificare",cents:-amount}];
      if(!move.category)issues.missingCategory++;
      if(move.splitParts!==undefined){
        const rows=move.splitParts;
        const valid=Array.isArray(rows)&&rows.length>=2&&rows.every(p=>p&&typeof p.category==="string"&&p.category&&cents(p.amount)>0)&&new Set(rows.map(p=>p.category)).size===rows.length&&rows.reduce((s,p)=>s+cents(p.amount),0)===-amount;
        if(valid)parts=rows.map(p=>({category:p.category,cents:cents(p.amount)}));
        else{issues.invalidSplit++;parts=[{category:"Da classificare",cents:-amount}]}
      }
      for(const p of parts)period.categories[p.category]=(period.categories[p.category]||0)+p.cents;
    }
    for(const p of periods)p.net=p.income+p.refunds-p.expenses;
    return {caseId:dataset.id,periods,issues,excluded,transfers};
  }
  function localPrompt(report,language,label){
    const en=language==="en";
    const instructions=en
      ? "Rewrite these facts in two or three short sentences in plain English. End with the suggested action. Keep the meaning. Do not add information, headings or digits."
      : "Riscrivi questi fatti in due o tre frasi brevi in italiano semplice. Chiudi con l’azione suggerita. Mantieni il significato. Non aggiungere informazioni, titoli o cifre.";
    const facts=[];
    const whole=report.periods.filter(p=>p.status==="complete");
    const last=whole.at(-1), previous=whole.at(-2);
    if(report.periods.some(p=>p.status==="partial")){
      facts.push(en?"The last month is incomplete and has a missing amount.":"L’ultimo mese è parziale e manca un importo.");
      if(last?.income===0)facts.push(en?"No income was recorded in the previous complete month.":"Nel mese completo precedente non sono state registrate entrate.");
      facts.push(en?"Suggested action: fill in the missing amount.":"Azione suggerita: completa l’importo mancante.");
    }else if(last&&previous){
      if(last.expenses>previous.expenses)facts.push(en?"Recorded expenses rose in the last month.":"Le uscite registrate sono aumentate nell’ultimo mese.");
      const increases=Object.entries(last.categories).map(([category,value])=>[category,value-(previous.categories[category]||0)])
        .filter(([,change])=>change>0).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([category])=>label(category));
      if(increases.length)facts.push((en?"Largest category increases: ":"Maggiori aumenti per categoria: ")+increases.join(", ")+".");
      facts.push(en?"Suggested action: check the categories that increased.":"Azione suggerita: controlla le categorie in aumento.");
    }
    return [instructions,...facts].join("\n");
  }
  function formatLocalAnswer(raw){
    if(typeof raw!=="string")return "";
    const text=raw.replace(/<think>[\s\S]*?<\/think>/giu,"").trim();
    if(!text||/\p{N}|<\/?think>/iu.test(text))return "";
    const words=text.split(/\s+/u);
    if(words.length<=80)return text;
    const short=words.slice(0,80).join(" ");
    const sentence=short.match(/^.*[.!?](?=\s|$)/su);
    return sentence?.[0]||"";
  }
  root.KoinAIAnalysis={analyze,localPrompt,formatLocalAnswer};
})(globalThis);
