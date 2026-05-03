import { useEffect, useReducer } from 'react';
import { AppShell } from './components/AppShell';
import { SourceEditor } from './components/SourceEditor';
import { ChipRail } from './components/ChipRail';
import { RewritePreview } from './components/RewritePreview';
import { ActionBar } from './components/ActionBar';
import { HistoryDrawer } from './components/HistoryDrawer';
import { PresetManager } from './components/PresetManager';
import { SettingsSheet } from './components/SettingsSheet';
import { AnnouncementRegion } from './components/AnnouncementRegion';
import { initialState, reducer } from './state/reducer';
import { loadPrefs, savePrefs } from './persistence/storage';

export default function App(){const [state,dispatch]=useReducer(reducer,initialState); useEffect(()=>{const p=loadPrefs();dispatch({type:'LOAD_PREFS',...p});},[]); useEffect(()=>savePrefs({networkEnabled:state.networkEnabled,aiAssistEnabled:state.aiAssistEnabled}),[state.networkEnabled,state.aiAssistEnabled]);
const copy=async()=>{await navigator.clipboard.writeText(state.rewrite);dispatch({type:'COPY_ANNOUNCE'});};
const share=async()=>{if(navigator.share) await navigator.share({text:state.rewrite});};
return <AppShell><h1 className='text-xl font-semibold mb-3'>Prompy</h1><p className='text-zinc-400 text-sm mb-3'>Local-first prompt keyboard surface</p><SourceEditor value={state.source} onChange={v=>dispatch({type:'SOURCE_CHANGED',value:v})}/><div className='my-3'><ChipRail chips={state.chips} onTone={t=>dispatch({type:'TOGGLE_TONE',value:t})}/></div><RewritePreview text={state.rewrite}/><div className='grid gap-3 mt-3'><HistoryDrawer items={state.history}/><PresetManager presets={state.presets}/><SettingsSheet networkEnabled={state.networkEnabled} aiAssistEnabled={state.aiAssistEnabled} onToggle={k=>dispatch({type:'LOAD_PREFS',networkEnabled:k==='networkEnabled'?!state.networkEnabled:state.networkEnabled,aiAssistEnabled:k==='aiAssistEnabled'?!state.aiAssistEnabled:state.aiAssistEnabled})}/></div><AnnouncementRegion message={state.announcement}/><ActionBar onCopy={copy} onReplace={()=>dispatch({type:'REPLACE_SOURCE'})} onShare={share} onSave={()=>dispatch({type:'SAVE_PRESET',name:'Preset '+new Date().toLocaleTimeString()})}/></AppShell>;}
