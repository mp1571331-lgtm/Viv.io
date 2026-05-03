import { ReactNode } from 'react';
export const AppShell=({children}:{children:ReactNode})=><div className='min-h-screen bg-zinc-950 text-zinc-100'><div className='mx-auto max-w-3xl px-3 pb-28 pt-4'>{children}</div></div>;
