// The games of challenge mode and of PLAY WITH FRIENDS, as far as menus, the backend and the
// arenas have to know them. How each one is won is in rules.js.

export const GAMES = {
  race: { name: 'RACE', arena: null, teams: false, min: 1, color: '#8dffb0', line: 'BE THE FIRST AT THE GATE. NO BOSS IN THE WAY', how: ['RUN THROUGH A LEVEL OF THE CAMPAIGN.', 'THE BOSS IS GONE, AND THE GATE STANDS WHERE IT WAITED.'] },
  tag: { name: 'TAG', arena: 'rooftops.json', teams: false, min: 2, color: '#ffc52e', line: 'DO NOT BE IT WHEN YOU CAN HELP IT', how: ['WHOEVER IS IT TOUCHES SOMEBODY TO PASS IT ON.', 'AFTER TWO MINUTES THE LEAST TIME AS IT WINS.'] },
  hide: { name: 'HIDE AND SEEK', arena: 'thicket.json', teams: false, min: 2, color: '#9af46a', line: 'CROUCH IN A BUSH AND HOLD YOUR BREATH', how: ['HOLD DOWN IN A BUSH OR BEHIND A STUMP TO HIDE.', 'SEEKERS SEARCH IT WITH THE STAFF. WHOEVER IS FOUND SEEKS TOO.'] },
  flag: { name: 'CAPTURE THE FLAG', arena: 'skybridge.json', teams: true, min: 2, color: '#ff7ad8', line: 'BRING THEIR FLAG HOME WHILE YOURS IS SAFE', how: ['TAKE THEIR FLAG AND CARRY IT TO YOURS. THREE OF THEM WIN.', 'HIT WHOEVER CARRIES YOUR FLAG, AND TOUCH IT TO SEND IT HOME.'] },
  volley: { name: 'VOLLEYBALL', arena: 'beach.json', teams: true, min: 2, color: '#19f0ff', line: 'THREE TOUCHES, THEN OVER. FIRST TO SEVEN', how: ['KEEP THE BALL OFF YOUR GROUND. THREE TOUCHES FOR EACH SIDE.', 'THE STAFF LOBS IT OVER, A DASH IN THE AIR SMASHES IT.'] },
};
export const ORDER = Object.keys(GAMES);
export const isGame = (v) => typeof v === 'string' && Object.hasOwn(GAMES, v);

/** Team 0 plays on the left. */
export const TEAMS = [{ name: 'BLUE', hex: '#4fb4ff' }, { name: 'RED', hex: '#ff5f57' }];

/** The computer players: what they are called, their color out of COLORS in net/protocol.js, and how good they are. */
export const FOES = [['EMBER', 1], ['CLOVER', 4], ['VIOLET', 8], ['SUNNY', 2], ['RIPPLE', 5], ['ROSIE', 9], ['MOSS', 3]];
export const SKILLS = ['EASY', 'NORMAL', 'HARD'];

/** One ball for everybody: the numbers of the volleyball court. The arena says where the net is. px and frames. */
export const BALL = { r: 19, gravity: 0.15, net: 150, wait: 96, up: 215, touches: 3 };
