(function(){
  "use strict";
  const $=id=>document.getElementById(id),t=(key,vars)=>NekoI18n.t(key,vars);
  const panel=$("aiLabPanel");
  let selected="regular",report=null,response=null;
  const label=category=>{const key=CATEGORY_LABEL_KEYS[category];return key?t(key):category};
  const node=(tag,text,className)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el};
  function currency(cents){return new Intl.NumberFormat(NekoI18n.getLocale(),{style:"currency",currency:"EUR"}).format(cents/100)}
  function monthText(p){
    const [year,month]=p.month.split("-").map(Number);
    const text=new Intl.DateTimeFormat(NekoI18n.getLocale(),{month:"short",year:"numeric"}).format(new Date(year,month-1,1));
    return p.status==="partial"?text+" · 1–"+Number(p.to.slice(-2)):text;
  }
  function renderResponse(){
    const root=$("aiLabResponse");root.replaceChildren();root.hidden=!response;
    if(!response)return;
    root.append(node("h4",t("ai_response_title")));
    if(response.text){
      root.append(node("p",response.text));
      return;
    }
    const {summary,observations,action,question}=response.structured;
    root.append(node("p",summary));
    const list=node("ul");
    for(const item of observations)list.append(node("li",item));
    root.append(list,node("h4",t("ai_action")),node("p",action));
    if(question)root.append(node("h4",t("ai_question")),node("p",question));
  }
  function syncButton(){const button=$("openAiLab");button.dataset.i18n=panel.hidden?"ai_try":"ai_close";button.textContent=t(button.dataset.i18n);button.setAttribute("aria-expanded",String(!panel.hidden))}
  function render(){
    syncButton();
    report=KoinAIAnalysis.analyze(KoinAIDemo.find(d=>d.id===selected));
    $("aiLabPrompt").value=KoinAIAnalysis.prompt(report,NekoI18n.getLanguage(),label);
    document.querySelectorAll("[data-ai-case]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.aiCase===selected)));
    const body=$("aiLabTotals");body.replaceChildren();
    for(const period of report.periods){
      const row=node("tr"),head=node("th",monthText(period));head.scope="row";
      head.append(node("small",t("ai_coverage_"+period.status)));row.append(head);
      for(const field of ["income","refunds","expenses","net"]){
        const cell=node("td",period.status==="unavailable"?t("ai_na"):currency(period[field]));
        if(field==="net"&&period.status!=="unavailable")cell.className=period.net<0?"out":"in";
        row.append(cell);
      }
      body.append(row);
    }
    const issues=$("aiLabIssues");issues.replaceChildren();
    for(const [key,count] of Object.entries(report.issues))if(count)issues.append(node("li",t("ai_issue_"+key,{count})));
    $("aiLabIssuesBox").hidden=!issues.children.length;
    renderResponse();
  }
  function clearResponse(){response=null;$("aiLabResponseInput").value="";$("aiLabStatus").textContent="";$("aiLabResponseStatus").textContent="";renderResponse()}
  $("openAiLab").onclick=()=>{
    panel.hidden=!panel.hidden;syncButton();
    if(!panel.hidden)render();
  };
  document.querySelectorAll("[data-ai-case]").forEach(button=>button.onclick=()=>{
    if(selected===button.dataset.aiCase)return;selected=button.dataset.aiCase;clearResponse();render();
  });
  $("aiLabCopy").onclick=()=>{
    const text=$("aiLabPrompt").value;
    const scratch=document.createElement("textarea");scratch.value=text;scratch.readOnly=true;scratch.style.cssText="position:fixed;left:-10000px;top:0";
    document.body.append(scratch);scratch.select();
    let copied=false;try{copied=document.execCommand("copy")}catch(error){}finally{scratch.remove()}
    NekoI18n.setText($("aiLabStatus"),copied?"ai_copied":"ai_copy_manual");
    if(!copied){$("aiLabPromptDetails").open=true;$("aiLabPrompt").focus();$("aiLabPrompt").select()}
  };
  $("aiLabOpenStudio").onclick=()=>{
    if(window.NekoApp&&typeof NekoApp.openAiStudio==="function"){
      try{NekoApp.openAiStudio();return}catch(error){NekoI18n.setText($("aiLabStatus"),"ai_open_failed");return}
    }
    const link=document.createElement("a");link.href="https://aistudio.google.com/";link.target="_blank";link.rel="noopener noreferrer";link.click();
  };
  window.onKoinAiStudioOpenFailed=()=>NekoI18n.setText($("aiLabStatus"),"ai_open_failed");
  $("aiLabShowResponse").onclick=()=>{
    const status=$("aiLabResponseStatus");
    try{
      response=KoinAIAnalysis.parsePastedResponse($("aiLabResponseInput").value,selected,$("aiLabPrompt").value);
      renderResponse();
      NekoI18n.setText(status,"ai_response_shown");
      status.className="status ok";
    }catch(error){
      response=null;renderResponse();
      const expectedErrors=["ai_response_empty","ai_response_request","ai_response_case","ai_response_long"];
      NekoI18n.setText(status,expectedErrors.includes(error.message)?error.message:"ai_response_invalid");
      status.className="status err";
    }
  };
  $("aiLabClearResponse").onclick=clearResponse;
  $("aiLabResponseInput").addEventListener("input",()=>{if(response){response=null;renderResponse()}$("aiLabResponseStatus").textContent=""});
  window.addEventListener("neko-language-applied",()=>{if(!panel.hidden)render()});
  window.KoinAILab={close:()=>{if(panel.hidden)return false;panel.hidden=true;syncButton();return true}};
})();
