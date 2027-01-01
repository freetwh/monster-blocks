'use strict';

// The game saves only toy IDs, cell coordinates and quarter turns. Rendering is disposable.
const GRID = 100000;
const HEIGHT = 256;
const UNLOCK = 12;
const ISLAND_COUNT = 12;
const cellKey = ({x, y, z}) => x + ',' + y + ',' + z;
const validCell = ({x, y, z}) => [x, y, z].every(Number.isInteger) &&
  Math.abs(x) <= GRID && Math.abs(z) <= GRID && y >= 0 && y < HEIGHT;

function createBook(catalog) {
  const key = 'monster-blocks.worlds.v2';
  const backup = key + '.previous';
  const ids = new Set(catalog.map(t => t.id));
  function read(name) {
    try {
      const data = JSON.parse(localStorage.getItem(name));
      if (data?.version !== 2 || !Array.isArray(data.found) || !Array.isArray(data.islands) ||
          ![3, ISLAND_COUNT].includes(data.islands.length) || !data.islands.every(Array.isArray) ||
          !Number.isInteger(data.index) || data.index < 0 || data.index >= data.islands.length) return;
      const found = new Set(data.found.filter(id => ids.has(id)));
      // Keep previously earned access if a gallery update retires a toy.
      const unlocked = data.unlocked === true || new Set(data.found.filter(id =>
        ids.has(id) || ['sword','bow','hammer','shield'].includes(id))).size >= UNLOCK;
      const islands = data.islands.map(items => {
        const cells = new Map();
        for (const b of items) {
          if (!b || !ids.has(b.id) || !validCell(b) || ![0,1,2,3].includes(b.turn)) continue;
          const {id,x,y,z,turn}=b;
          cells.set(cellKey(b), {id,x,y,z,turn});
        }
        return cells;
      });
      const completed=new Set(Array.isArray(data.completed)?data.completed.filter(id=>typeof id==='string'):[]);
      return {found, islands, index: data.index, completed, unlocked};
    } catch { return undefined; }
  }
  const original = read(key);
  const book = original || read(backup) || {
    found: new Set(), completed:new Set(), islands: [], index: 0
  };
  // Expand old three-island saves in memory. Keep the original intact until the next save.
  while (book.islands.length < ISLAND_COUNT) book.islands.push(new Map());
  const hadAccess = book.unlocked;
  Object.defineProperty(book,'unlocked',{get:()=>hadAccess || book.found.size>=UNLOCK});
  let last = original && localStorage.getItem(key);
  book.saved = true;
  book.save = () => {
    const value = JSON.stringify({
      version: 2, index: book.index, found: [...book.found],
      completed:[...book.completed], unlocked:book.unlocked,
      islands: book.islands.map(m => [...m.values()])
    });
    try {
      if (last) localStorage.setItem(backup, last);
      localStorage.setItem(key, value);
      last = value;
      book.saved = true;
    } catch {
      book.saved = false;
    }
    return book.saved;
  };
  return book;
}

const vocabulary = {
  build: ["Let's build!", '点草地放积木'],
  top: ['On top!', '在上面'], higher: ['Higher!', '再高一点'], under: ['Under!', '在下面'],
  left: ['Left!', '左边'], right: ['Right!', '右边'], next: ['Next to!', '紧挨着'],
  between: ['Between!', '夹在中间'], long: ['So long!', '好长呀'],
  square: ['A square!', '正方形'], rectangle: ['A rectangle!', '长方形'],
  circle: ['A circle!', '圆形'], cube: ['A cube!', '正方体'], roof: ['A roof!', '屋顶'],
  off: ['Take it off!', '拆下来'], turn: ['Turn!', '转一转']
};

// Prefer a newly completed shape over the last movement. Use screen space for left/right.
function describePlacement(cells, b, horizontal, recent, highlight = []) {
  const at = (x,y,z) => cells.get(cellKey({x:b.x+x, y:b.y+y, z:b.z+z}));
  const solid = block => block && ['red','blue','green','brick','wood','door','window'].includes(block.id);
  const choose = (...words) => words.find(id => !recent.includes(id)) || words[0];
  const below = at(0,-1,0);
  if (b.id === 'triangle' && solid(below)) return 'roof';
  if (solid(b)) {
    // Rectangular outlines and solid rectangles in the ground or either vertical plane.
    const axes = [[1,0,0],[0,0,1],[0,1,0]];
    for (const [i,j] of [[0,1],[0,2],[1,2]]) {
      const cell = (u,v) => at(...axes[i].map((n,k) => n*u + axes[j][k]*v));
      // Flood the connected face. This also catches the final piece in the middle
      // of an edge on a hollow frame, even if all four corners were there already.
      const visited = new Set([b]);
      const pending = [[0,0]];
      let left=0, right=0, back=0, front=0;
      while (pending.length) {
        const [u,v]=pending.pop();
        left=Math.min(left,u);
        right=Math.max(right,u);
        back=Math.min(back,v);
        front=Math.max(front,v);
        for (const [du,dv] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const next=cell(u+du,v+dv);
          if (solid(next) && !visited.has(next)) {
            pending.push([u+du,v+dv]);
            visited.add(next);
          }
        }
      }
      if (left===right || back===front || left*right*back*front!==0) continue;
      const edge = new Set();
      for (let u=left;u<=right;u++) edge.add(cell(u,back)).add(cell(u,front));
      for (let v=back;v<=front;v++) edge.add(cell(left,v)).add(cell(right,v));
      if ([...edge].every(block => visited.has(block))) {
        highlight.push(...edge);
        return right-left===front-back ? 'square' : 'rectangle';
      }
    }
  }
  if (at(0,1,0) && below) return 'between';
  if (at(0,1,0)) return 'under';
  const neighbors = [[1,0],[-1,0],[0,1],[0,-1]].filter(([x,z])=>at(x,0,z));
  if (neighbors.some(([x,z]) => at(-x,0,-z))) return 'between';
  if (below) return b.y > 1 ? choose('higher','top') : 'top';
  if (neighbors.some(([x,z]) => at(2*x,0,2*z) && at(3*x,0,3*z))) return 'long';
  if (neighbors.length) {
    const [x,z] = neighbors[0];
    const dx = horizontal(-x,-z);
    if (Math.abs(dx) < .45) return 'next';
    return choose(dx > 0 ? 'right' : 'left', 'next');
  }
  if (b.id === 'wheel') return 'circle';
  if (['red','blue','green'].includes(b.id)) return choose('cube',b.id);
  return b.id;
}
