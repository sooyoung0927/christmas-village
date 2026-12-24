// 첫 스크립트: 시즌이 끝났으면 안내만 띄우고, 아니면 마을(main.ts)을 불러온다.
import { checkSeasonClosed, showSeasonClosed } from './season';

const village = await checkSeasonClosed() ? null : import('./main');
if (village) await village;
else showSeasonClosed();
