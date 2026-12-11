(function(){
  "use strict";
  let recoveryLocked=false;
  function showError(recovery=false){
    recoveryLocked=recoveryLocked||recovery;
    document.getElementById("koinDataError")?.remove();
    const overlay=document.createElement("div");overlay.id="koinDataError";overlay.className="modal";overlay.style.display="flex";
    overlay.setAttribute("role","alertdialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-labelledby","koinDataErrorTitle");
    const sheet=document.createElement("div");sheet.className="sheet";
    const title=document.createElement("h3");title.id="koinDataErrorTitle";title.textContent=NekoI18n.t(recovery?"storage_recovery_title":"storage_save_title");sheet.append(title);
    const message=document.createElement("p");message.textContent=NekoI18n.t(recovery?"storage_recovery_help":"storage_save_failed");sheet.append(message);
    if(recovery){
      const exportButton=document.createElement("button");exportButton.className="primary";exportButton.textContent=NekoI18n.t("storage_export_raw");
      exportButton.onclick=()=>{
        try{
          const store=KoinData.createStore(localStorage),content=JSON.stringify({format:"koin-recovery-raw-v1",exportedAt:new Date().toISOString(),storage:store.raw()},null,2);
          if(window.NekoApp?.saveTextFile){window.NekoApp.saveTextFile("koin-recupero.json","application/json",content);return}
          const url=URL.createObjectURL(new Blob([content],{type:"application/json"})),link=document.createElement("a");link.href=url;link.download="koin-recupero.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        }catch(error){message.textContent=NekoI18n.t("storage_export_failed")}
      };
      sheet.append(exportButton);
    }
    if(recovery)for(const child of document.body.children)child.inert=true;
    const button=document.createElement("button");button.className="secondary";button.textContent=NekoI18n.t(recovery?"storage_retry":"close");
    button.onclick=()=>recovery?location.reload():overlay.remove();sheet.append(button);overlay.append(sheet);document.body.append(overlay);button.focus();
  }
  window.KoinDataUI={showError,isRecoveryLocked:()=>recoveryLocked};
})();
