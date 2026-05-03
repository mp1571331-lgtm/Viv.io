import { HistoryItem } from '../types';
export const HistoryDrawer=({items}:{items:HistoryItem[]})=><section className='rounded-2xl bg-zinc-900 p-4'><h3 className='text-sm text-zinc-400'>History</h3><ul className='text-xs mt-2 space-y-1'>{items.slice(0,5).map(i=><li key={i.id} className='truncate'>{i.source}</li>)}</ul></section>;
