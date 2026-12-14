(function(root){
  "use strict";
  const requestHeader="KOIN · AI DEMO";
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
  function prompt(report,language="it",label=category=>category){
    // Whitelist aggregates. No movement identifiers, descriptions, notes or app state.
    const euro=n=>(n/100).toFixed(2);
    const data={caseId:report.caseId,currency:"EUR",periods:report.periods.map(p=>({month:p.month,coverage:p.status,from:p.from,to:p.to,missingAmounts:p.missingAmounts,
      incomeEUR:p.status==="unavailable"?null:euro(p.income),refundsEUR:p.status==="unavailable"?null:euro(p.refunds),
      grossExpensesEUR:p.status==="unavailable"?null:euro(p.expenses),netRecordedFlowEUR:p.status==="unavailable"?null:euro(p.net),
      categoriesEUR:Object.fromEntries(Object.entries(p.categories).map(([k,v])=>[label(k),euro(v)]))})),issues:{...report.issues},excludedRows:report.excluded,transferRows:report.transfers};
    const instructions=language==="en"?
      'You are testing Koin with entirely fictional data. Koin has already calculated the totals below. Explain them without recalculating or changing them. EUR amounts are euro strings. coverage=complete means complete DEMO records; partial means only the given dates; unavailable means no data, not zero. Missing amounts make the known totals incomplete. Net recorded flow is income + refunds - gross expenses, not a bank balance. Refunds are recorded in the month received, separately from other income; never subtract them again. Transfers and excluded rows were already removed. Bad splits keep the full valid expense under Uncategorized; invalid dates and missing amounts were omitted. Do not invent causes, employers, merchants, confirmed recurrences, absent amounts or future savings. Do not compare partial and full months by percentage, divide by zero, or infer no real income from no recorded income. Reply in English in plain text. Start with one short sentence, then give up to three brief observations, one practical next step and, if useful, one question. Use at most 180 words. No tables, code, HTML, new numeric totals, external tools or links. Prioritize data issues when present.':
      'Stai provando Koin con dati interamente fittizi. Koin ha già calcolato i totali qui sotto: spiegali senza ricalcolarli o modificarli. Gli importi EUR sono stringhe in euro. coverage=complete indica dati DEMO completi; partial copre soltanto le date indicate; unavailable significa dati assenti, non zero. Gli importi mancanti rendono incompleti i valori noti. Il flusso registrato è entrate + rimborsi - uscite lorde, non un saldo bancario. I rimborsi sono già contati nel mese d’incasso e separati dalle altre entrate: non sottrarli di nuovo. Trasferimenti e righe escluse sono già stati rimossi. Le divisioni errate mantengono l’intera spesa valida in Da classificare; date impossibili e importi mancanti non entrano nei totali. Non inventare cause, datori di lavoro, commercianti, ricorrenze confermate, importi assenti o risparmi futuri. Non confrontare percentualmente mesi parziali e interi, dividere per zero o dedurre reddito reale nullo dall’assenza di entrate registrate. Rispondi in italiano e in testo semplice. Inizia con una frase breve, poi scrivi fino a tre osservazioni, una sola azione concreta e, se serve, una domanda. Usa al massimo 180 parole. Nessuna tabella, codice, HTML, nuovo totale numerico, strumento esterno o link. Dai priorità ai problemi dei dati quando presenti.';
    return requestHeader+"\n"+instructions+"\n\n"+JSON.stringify(data,null,2);
  }
  function checkLength(text){
    if(text.trim().split(/\s+/u).length>180)throw new Error("ai_response_long");
  }
  function parsePastedResponse(raw,expectedCase,request){
    const text=raw.trim();
    if(!text)throw new Error("ai_response_empty");
    const isRequest=text.startsWith(requestHeader)||text===request?.trim()||
      /^(?:Stai provando Koin con dati interamente fittizi\.|You are testing Koin with entirely fictional data\.)/u.test(text);
    if(isRequest)throw new Error("ai_response_request");
    if(text.length>12000)throw new Error("ai_response_long");

    // Keep responses from the previous demo usable, including a code block with an introduction.
    const fencedJson=text.match(/(?:^|\n)[ \t]*```json[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```(?=\s|$)/i);
    if(fencedJson||/^(?:[{\[]|```)/u.test(text)){
      const structured=parseResponse(fencedJson?fencedJson[1]:text,expectedCase);
      return {structured};
    }

    checkLength(text);
    return {text};
  }
  function parseResponse(raw,expectedCase){
    if(typeof raw!=="string"||raw.length>12000)throw new Error("ai_response_invalid");
    const text=raw.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,"");
    let data;try{data=JSON.parse(text)}catch(error){throw new Error("ai_response_invalid")}
    if(data?.currency==="EUR"&&Array.isArray(data.periods))throw new Error("ai_response_request");
    const fields=["caseId","summary","observations","action","question"];
    if(!data||Array.isArray(data)||typeof data!=="object"||Object.keys(data).length!==5||!fields.every(key=>Object.hasOwn(data,key)))throw new Error("ai_response_invalid");
    if(data.caseId!==expectedCase)throw new Error("ai_response_case");
    if(!Array.isArray(data.observations)||data.observations.length<1||data.observations.length>3)throw new Error("ai_response_invalid");
    const values=[data.summary,...data.observations,data.action,data.question];
    if(values.some(v=>typeof v!=="string")||[data.summary,...data.observations,data.action].some(v=>!v.trim()))throw new Error("ai_response_invalid");
    checkLength(values.join(" "));
    return {summary:data.summary.trim(),observations:data.observations.map(v=>v.trim()),action:data.action.trim(),question:data.question.trim()};
  }
  root.KoinAIAnalysis={analyze,prompt,parseResponse,parsePastedResponse};
})(globalThis);
