import { finishes, flows } from './finishes.mjs';
finishes('level1.json');
flows('level1.json', { ride: 20000 });
