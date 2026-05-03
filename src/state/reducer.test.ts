import { describe,it,expect,vi } from 'vitest';
import { reducer, initialState } from './reducer';
describe('reducer',()=>{it('updates source',()=>{const s=reducer(initialState,{type:'SOURCE_CHANGED',value:'quick reply'}); expect(s.rewrite.length).toBeGreaterThan(1);}); it('copy announce',()=>expect(reducer(initialState,{type:'COPY_ANNOUNCE'}).announcement).toContain('copied')); it('settings persistence style load',()=>expect(reducer(initialState,{type:'LOAD_PREFS',networkEnabled:true,aiAssistEnabled:false}).networkEnabled).toBe(true));});
