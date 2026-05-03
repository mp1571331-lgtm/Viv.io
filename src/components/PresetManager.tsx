import { Preset } from '../types';
export const PresetManager=({presets}:{presets:Preset[]})=><section className='rounded-2xl bg-zinc-900 p-4'><h3 className='text-sm text-zinc-400'>Presets</h3><ul className='text-xs mt-2 space-y-1'>{presets.slice(0,5).map(p=><li key={p.id}>{p.name}</li>)}</ul></section>;
