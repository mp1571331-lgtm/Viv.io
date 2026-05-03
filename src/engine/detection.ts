import { ChipState, DetectResult, Mode, Intent } from '../types';
const modeRules: Record<Mode,string[]>={short:['brief','concise','short','one line','quick reply','caption'],detailed:['detailed','step-by-step','plan','report','prd','comprehensive'],image:['image','logo','poster','thumbnail','scene','cinematic','photoreal','ratio'],study:['explain','teach me','notes','exam','quiz','flashcards','revise'],code:['bug','stack trace','function','api','sql','regex','typescript','python','refactor']};
const intents: Record<Intent,string[]>={rewrite:['rewrite','rephrase'],ask:['ask','question'],explain:['explain'],summarise:['summarise','summary','tl;dr'],compare:['compare','vs'],plan:['plan','roadmap'],debug:['debug','fix'],create:['create','generate','build']};
const dedupe=<T,>(arr:T[])=>[...new Set(arr)];
export const preprocess=(input:string)=>{const preserve=[...(input.match(/`[^`]+`|```[\s\S]*?```|"[^"]+"|'[^']+'/g)??[])];return {normalized:input.trim().replace(/\s+/g,' '),preserve};};
export function detect(input:string):DetectResult{const p=preprocess(input); const low=p.normalized.toLowerCase(); const modeScores=Object.entries(modeRules).map(([m,k])=>[m,k.reduce((a,w)=>a+(low.includes(w)?1:0),0)] as const); modeScores.sort((a,b)=>b[1]-a[1]);
const mode=(modeScores[0][0] as Mode)||'detailed'; const modeScore=modeScores[0][1];
const intent=(Object.entries(intents).sort((a,b)=>b[1].filter(w=>low.includes(w)).length-a[1].filter(w=>low.includes(w)).length)[0]?.[0] as Intent)||'create';
const tone=dedupe((['professional','friendly','direct','academic','casual'] as const).filter(t=>low.includes(t)));
const audience=(['beginner','expert','client','student','team'] as const).find(a=>low.includes(a));
const format=(['email','bullets','table','json','markdown','caption','checklist'] as const).find(f=>low.includes(f));
const constraints=[] as {key:string;value:string}[]; if(/\b\d+\s?(words?|chars?)\b/.test(low)) constraints.push({key:'length',value:low.match(/\b\d+\s?(words?|chars?)\b/)![0]}); if(low.includes('avoid')) constraints.push({key:'avoid',value:low.split('avoid')[1]?.split(/[.,;]/)[0]?.trim()||''});
const confidence=Math.min(0.95,0.45+modeScore*0.12+(tone.length?0.07:0)+(format?0.07:0)+(audience?0.07:0));
const chips:ChipState={mode,intent,tone:[...tone],audience,format,constraints,suggested:confidence<0.75?{tone:!tone.length,audience:!audience,format:!format,constraints:!constraints.length}:undefined};
return {chips,confidence,language:/[\u0400-\u04FF]/.test(p.normalized)?'cyrillic':'latin',preserveSpans:p.preserve}; }
export {dedupe};
