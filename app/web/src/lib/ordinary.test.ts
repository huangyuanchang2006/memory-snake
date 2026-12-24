import {expect,it} from 'vitest';
import {buildLocalCompanionResponse as respond} from './api';
it('anchors the fallback to what was actually said and respects silence',()=>{
  expect(respond('今天真的好累，什么都不想做。').reply).toContain('歇');
  expect(respond('终于把拖了好久的事情做完了。').fruitType).toBe('happy_apple');
  expect(respond('今天吃到了一块很好吃的蛋糕。').reply).toContain('甜');
  expect(respond('没有吃到好吃的蛋糕').reply).not.toContain('甜');
  expect(respond('晚风吹过',true).reply).toBe('');
});
