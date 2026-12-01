/* Démarrage, authentification d'un lecteur, synchronisation automatique. */
(function(){
  "use strict";
  const SC=window.SCDisplay,el=id=>document.getElementById(id);
  let refreshTimer=null,clockTimer=null,busy=false,viewing=false,requestCounter=0;
  const show=(id,yes)=>el(id).classList.toggle("hidden",!yes);
  function notice(message,error=false){el("notice").textContent=message;el("notice").className=`notice ${error?"error":"success"}`;}
  function hideNotice(){show("notice",false);}
  function status(on){el("connection-state").classList.toggle("connected",on);el("connection-text").textContent=on?"Supabase connecté":"Non connecté";}
  function stop(){viewing=false;requestCounter++;clearInterval(refreshTimer);clearInterval(clockTimer);refreshTimer=null;clockTimer=null;}
  function screen(which){show("setup-panel",which==="setup");show("login-panel",which==="login");show("dashboard",which==="dashboard");show("logout",which==="dashboard");}
  async function refresh(){
    if(!viewing||busy)return;
    const number=requestCounter;busy=true;
    try{
      const data=await SC.api.fetchAll();
      if(number!==requestCounter||!viewing)return;
      SC.dashboard.render(data);hideNotice();
    }catch(e){if(number===requestCounter)notice("Impossible de charger les données : "+e.message,true);}
    finally{busy=false;}
  }
  function startDashboard(){stop();viewing=true;screen("dashboard");SC.dashboard.tick();clockTimer=setInterval(()=>SC.dashboard.tick(),1000);refresh();refreshTimer=setInterval(refresh,SC.options.refreshMs);}
  async function verifySession(){
    const {data,error}=await SC.client.auth.getUser();
    if(error||!data?.user){screen("login");return;}
    try{const allowed=await SC.api.authorizeViewer();if(!allowed){await SC.client.auth.signOut();screen("login");notice("Ce compte n'est pas autorisé à consulter ce tableau de bord.",true);return;}startDashboard();}
    catch(e){screen("login");notice(e.message,true);}
  }
  el("setup-form").addEventListener("submit",async e=>{
    e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;
    try{const cfg=SC.connect(el("project-url").value,el("project-key").value);SC.saveConfig(cfg);status(true);hideNotice();await verifySession();}
    catch(err){status(false);screen("setup");notice(err.message,true);}
    finally{button.disabled=false;}
  });
  el("login-form").addEventListener("submit",async e=>{
    e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;
    try{
      const {error}=await SC.client.auth.signInWithPassword({email:el("email").value.trim(),password:el("password").value});
      el("password").value="";if(error)throw error;
      if(!await SC.api.authorizeViewer()){await SC.client.auth.signOut();throw Error("Compte non autorisé : ajoutez son user_id à dashboard_viewers.");}
      hideNotice();startDashboard();
    }catch(err){notice(err.message,true);}
    finally{button.disabled=false;}
  });
  el("logout").addEventListener("click",async()=>{stop();try{await SC.client?.auth.signOut();}catch{}screen("login");notice("Déconnexion effectuée.");});
  el("change-config").addEventListener("click",async()=>{stop();try{await SC.client?.auth.signOut();}catch{}SC.client=null;SC.clearConfig();status(false);screen("setup");hideNotice();});
  el("refresh").addEventListener("click",refresh);
  (async()=>{
    screen("setup");status(false);
    const cfg=SC.loadConfig();if(!cfg)return;
    el("project-url").value=cfg.url;el("project-key").value=cfg.key;
    try{SC.connect(cfg.url,cfg.key);status(true);await verifySession();}
    catch(e){screen("setup");status(false);notice(e.message,true);}
  })();
})();
