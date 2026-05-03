import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';
import { vi,it,expect } from 'vitest';
Object.assign(navigator,{clipboard:{writeText:vi.fn().mockResolvedValue(undefined)}});
it('copy action works', async()=>{render(<App/>); fireEvent.change(screen.getByLabelText('Source input'),{target:{value:'quick reply email'}}); fireEvent.click(screen.getByLabelText('Copy')); expect(navigator.clipboard.writeText).toHaveBeenCalled();});
