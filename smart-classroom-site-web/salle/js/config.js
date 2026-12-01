/* Configuration publique Supabase ; jamais de SERVICE_ROLE ni DEVICE_TOKEN ici. */
(function(){
  "use strict";
  const SC = window.SCDisplay = window.SCDisplay || {};
  SC.options = {room:"B12", timezone:"Africa/Casablanca", refreshMs:10000, configKey:"sc_display_public_config_v1"};
  SC.client = null;
  SC.validateConfig = (url,key) => {
    const cleanUrl = String(url||"").trim().replace(/\/+$/,"");
    const cleanKey = String(key||"").trim();
    if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cleanUrl)) throw Error("URL Supabase invalide.");
    if(!cleanKey || cleanKey.startsWith("sb_secret_") || /service_role/i.test(cleanKey)) throw Error("Utilisez uniquement une clé publique (publishable / anon).");
    return {url:cleanUrl,key:cleanKey};
  };
  SC.connect = (url,key) => {
    if(!window.supabase?.createClient) throw Error("Bibliothèque Supabase indisponible. Vérifiez Internet.");
    const cfg=SC.validateConfig(url,key);
    SC.client=window.supabase.createClient(cfg.url,cfg.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
    return cfg;
  };
  SC.saveConfig = cfg => {localStorage.setItem(SC.options.configKey,JSON.stringify(cfg));localStorage.setItem("smart_classroom_config",JSON.stringify(cfg));};
  SC.loadConfig = () => {
    try{const cfg=JSON.parse((localStorage.getItem(SC.options.configKey)||localStorage.getItem("smart_classroom_config")||"null"));return cfg?SC.validateConfig(cfg.url,cfg.key):null;}catch{return null;}
  };
  SC.clearConfig = () => {localStorage.removeItem(SC.options.configKey);localStorage.removeItem("smart_classroom_config");};
})();
