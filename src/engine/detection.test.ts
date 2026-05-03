import { describe,it,expect } from 'vitest';
import { detect, dedupe, preprocess } from './detection';
import { renderRewrite } from './rewrite';
describe('detection',()=>{it('detects code mode',()=>expect(detect('debug TypeScript API bug').chips.mode).toBe('code')); it('dedupes chips',()=>expect(dedupe(['a','a'])).toEqual(['a'])); it('preserves code spans',()=>expect(preprocess('fix `const a=1`').preserve.length).toBe(1)); it('renders rewrite',()=>expect(renderRewrite('please explain photosynthesis',{mode:'study',intent:'explain',tone:[],constraints:[]}).includes('Topic')).toBe(true));});
