import { finishes, flows } from './finishes.mjs';
finishes('level2.json');
flows('level2.json', { ride: 20000 });
