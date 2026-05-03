import { EditorState, Preset } from '../types';
import { detect } from '../engine/detection';
import { renderRewrite } from '../engine/rewrite';
export type Action = {type:'SOURCE_CHANGED';value:string}|{type:'TOGGLE_TONE';value:any}|{type:'SET_CHIP';key:'mode'|'intent'|'audience'|'format';value:any}|{type:'COPY_ANNOUNCE'}|{type:'REPLACE_SOURCE'}|{type:'SAVE_PRESET';name:string}|{type:'LOAD_PREFS';networkEnabled:boolean;aiAssistEnabled:boolean};
export const initialState:EditorState={source:'',chips:{mode:'detailed',intent:'create',tone:[],constraints:[]},intent:{confidence:0,language:'latin'},rewrite:'',history:[],presets:[],networkEnabled:false,aiAssistEnabled:false,announcement:''};
export function reducer(state:EditorState,action:Action):EditorState{switch(action.type){case'SOURCE_CHANGED':{const d=detect(action.value); const rewrite=renderRewrite(action.value,d.chips); return {...state,source:action.value,chips:d.chips,intent:{confidence:d.confidence,language:d.language},rewrite,history:action.value?([{id:crypto.randomUUID(),source:action.value,rewrite,createdAt:Date.now()},...state.history].slice(0,30)):state.history};}
case'TOGGLE_TONE':{const tone=state.chips.tone.includes(action.value)?state.chips.tone.filter(t=>t!==action.value):[...state.chips.tone,action.value]; const chips={...state.chips,tone}; return {...state,chips,rewrite:renderRewrite(state.source,chips)};}
case'SET_CHIP':{const chips={...state.chips,[action.key]:action.value}; return {...state,chips,rewrite:renderRewrite(state.source,chips)};}
case'COPY_ANNOUNCE': return {...state,announcement:'Rewritten prompt copied'};
case'REPLACE_SOURCE': return {...state,source:state.rewrite,announcement:'Source replaced'};
case'SAVE_PRESET':{const preset:Preset={id:crypto.randomUUID(),name:action.name,chips:state.chips,createdAt:Date.now()}; return {...state,presets:[preset,...state.presets],announcement:'Preset saved'};}
case'LOAD_PREFS': return {...state,networkEnabled:action.networkEnabled,aiAssistEnabled:action.aiAssistEnabled};
default:return state;}}
