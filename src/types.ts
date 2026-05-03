export type Mode = 'short'|'detailed'|'image'|'study'|'code';
export type Intent = 'rewrite'|'ask'|'explain'|'summarise'|'compare'|'plan'|'debug'|'create';
export type Tone = 'professional'|'friendly'|'direct'|'academic'|'casual';
export type Audience = 'beginner'|'expert'|'client'|'student'|'team';
export type OutputFormat = 'email'|'bullets'|'table'|'json'|'markdown'|'caption'|'checklist';

export interface Constraint { key:string; value:string; }
export interface ChipState { mode:Mode; intent:Intent; tone:Tone[]; audience?:Audience; format?:OutputFormat; constraints:Constraint[]; suggested?:Partial<Record<'tone'|'audience'|'format'|'constraints', boolean>>; }
export interface DetectResult { chips:ChipState; confidence:number; language:string; preserveSpans:string[]; }
export interface HistoryItem { id:string; source:string; rewrite:string; createdAt:number; }
export interface Preset { id:string; name:string; chips:ChipState; createdAt:number; }
export interface EditorState { source:string; chips:ChipState; intent:{confidence:number; language:string}; rewrite:string; history:HistoryItem[]; presets:Preset[]; networkEnabled:boolean; aiAssistEnabled:boolean; announcement:string; }
