import { finishes, flows } from './finishes.mjs';
finishes('level6.json');
flows('level6.json', { ride: 40000, floor: true });
