(function(root){
  "use strict";
  const pad=n=>String(n).padStart(2,"0");
  const iso=(y,m,d)=>`${String(y).padStart(4,"0")}-${pad(m)}-${pad(d)}`;
  function dateKey(value){
    const text=String(value??"").trim();
    const local=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
    const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    const [y,m,d]=local?[+local[3],+local[2],+local[1]]:match?match.slice(1).map(Number):[];
    if(!y||m<1||m>12||d<1||d>new Date(y,m,0).getDate())return "";
    return iso(y,m,d);
  }
  function lastMonths(months,today=new Date()){
    const y=today.getFullYear(),m=today.getMonth(),d=today.getDate();
    const start=new Date(y,m-months,1);
    const sy=start.getFullYear(),sm=start.getMonth()+1;
    return {from:iso(sy,sm,Math.min(d,new Date(sy,sm,0).getDate())),to:iso(y,m+1,d)};
  }
  const csvCell=value=>`"${String(value??"").replace(/"/g,'""')}"`;
  const safeText=value=>{
    const text=String(value??"").replace(/[\r\n\t]/g," ");
    return /^\s*[=+\-@＝＋－＠]/.test(text)?"'"+text:text;
  };
  function makeCsv(moves,from,to,getParts=()=>null){
    if(!from||!to||dateKey(from)!==from||dateKey(to)!==to||from>to)throw new RangeError("Invalid date range");
    const rows=moves.flatMap(move=>{
      const day=dateKey(move.date), amount=Number(move.amount);
      if(!day||day<from||day>to||move.amount==null||move.amount===""||!Number.isFinite(amount))return [];
      const category=String(move.category??"");
      const type=/^(trasferimenti|giroconti?)$/i.test(category.trim())?"Trasferimento":amount<0?"Uscita":"Entrata";
      const parts=getParts(move);
      const split=parts?parts.map(part=>`${part.category}: ${Number(part.amount).toFixed(2)}`).join(" | "):"";
      return [[day,amount.toFixed(2),safeText(category),type,move.excludeStats?"Sì":"No",safeText(split)]];
    }).sort((a,b)=>a[0].localeCompare(b[0]));
    const header=["Data","Importo EUR","Categoria","Tipo","Escluso statistiche","Ripartizione categorie"];
    return {count:rows.length,csv:"\uFEFF"+[header,...rows].map(row=>row.map(csvCell).join(";")).join("\r\n")+"\r\n"};
  }
  root.KoinAnalysisExport={lastMonths,makeCsv,dateKey};
})(globalThis);
