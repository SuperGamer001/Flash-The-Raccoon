import { finishes, flows } from './finishes.mjs';
finishes('level5.json');
flows('level5.json', { ride: 20000, floor: true });
