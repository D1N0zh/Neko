(function(){
  "use strict";
  const $=id=>document.getElementById(id),t=(key,vars)=>NekoI18n.t(key,vars);
  const panel=$("aiLabPanel");
  let selected="regular",report=null,response="",busy=false;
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
    root.append(node("h4",t("ai_response_title")),node("p",response));
  }
  function syncButton(){const button=$("openAiLab");button.dataset.i18n=panel.hidden?"ai_try":"ai_close";button.textContent=t(button.dataset.i18n);button.setAttribute("aria-expanded",String(!panel.hidden))}
  function render(){
    syncButton();
    report=KoinAIAnalysis.analyze(KoinAIDemo.find(d=>d.id===selected));
    syncControls();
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
  function setStatus(key,params){
    const status=$("aiLabStatus");
    if(key)NekoI18n.setText(status,key,params);
    else status.textContent="";
  }
  function syncControls(){
    const state=window.NekoApp?.localAnalysisStatus?.()||"unsupported";
    $("aiLabDownload").hidden=state!=="missing";
    $("aiLabAnalyze").hidden=state!=="modelReady"&&state!=="busy";
    $("aiLabDownload").disabled=busy;
    $("aiLabAnalyze").disabled=busy||state==="busy";
    document.querySelectorAll("[data-ai-case]").forEach(button=>button.disabled=busy);
    if(state==="unsupported")setStatus("ai_local_unsupported");
  }
  $("openAiLab").onclick=()=>{
    panel.hidden=!panel.hidden;
    syncButton();
    if(!panel.hidden)render();
  };
  document.querySelectorAll("[data-ai-case]").forEach(button=>button.onclick=()=>{
    if(busy||selected===button.dataset.aiCase)return;
    selected=button.dataset.aiCase;
    response="";
    setStatus();
    render();
  });
  $("aiLabDownload").onclick=()=>{
    if(busy)return;
    busy=true;
    setStatus("ai_local_downloading",{percent:0});
    syncControls();
    NekoApp.downloadLocalAnalysisModel();
  };
  $("aiLabAnalyze").onclick=()=>{
    if(busy||!report)return;
    busy=true;
    response="";
    renderResponse();
    setStatus("ai_local_running");
    syncControls();
    NekoApp.analyzeExpensesLocally(KoinAIAnalysis.localPrompt(report,NekoI18n.getLanguage(),label));
  };
  window.onKoinLocalAnalysis=(state,detail)=>{
    if(!busy){syncControls();return;}
    if(state==="progress"){
      setStatus("ai_local_downloading",{percent:detail});
      return;
    }
    busy=false;
    syncControls();
    if(state==="modelReady")setStatus("ai_local_ready");
    else if(state==="answer"){
      response=KoinAIAnalysis.formatLocalAnswer(detail);
      setStatus(response?null:"ai_local_analysis_failed");
      renderResponse();
    }else if(state==="downloadFailed")setStatus("ai_local_download_failed");
    else if(state==="unsupported")setStatus("ai_local_unsupported");
    else setStatus("ai_local_analysis_failed");
  };
  window.addEventListener("neko-language-applied",()=>{if(!panel.hidden)render()});
  window.KoinAILab={close:()=>{if(panel.hidden)return false;panel.hidden=true;syncButton();return true}};
})();
