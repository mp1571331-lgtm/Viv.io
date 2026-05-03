export const prefKey='prompy_prefs';
export const savePrefs=(p:{networkEnabled:boolean;aiAssistEnabled:boolean})=>localStorage.setItem(prefKey,JSON.stringify(p));
export const loadPrefs=()=>{try{return JSON.parse(localStorage.getItem(prefKey)||'{"networkEnabled":false,"aiAssistEnabled":false}');}catch{return {networkEnabled:false,aiAssistEnabled:false};}};
