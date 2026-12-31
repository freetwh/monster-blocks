'use strict';

// Each column is listed from the grass up. A pair turns a piece by quarter turns.
const SCENES = (() => {
  function scene(id, name, en, build) {
    const cells = [];
    function stack(x, z, ...pieces) {
      pieces.forEach((piece, y) => {
        const [id, turn] = Array.isArray(piece) ? piece : [piece, 0];
        cells.push({id, x, y, z, turn});
      });
    }
    build(stack);
    return {id, name, en, cells};
  }

  return [
    scene('cottage', '花园小屋', 'Garden', stack => {
      // A peaked roof with stepped eaves on both sides.
      for (const z of [-2, -1, 0]) {
        for (const x of [-1, 1]) {
          const wall = z === -1 ? ['window', 1] : z === 0 ? 'window' : 'brick';
          stack(x, z, 'wood', wall, ['stairs', x === 1 ? 1 : 3]);
        }
        stack(0, z, z === 0 ? 'door' : 'wood', z === -2 ? 'window' : 'brick', 'red', 'triangle');
      }
      for (const side of [-1, 1]) {
        stack(2 * side, 2, 'fence');
        stack(side, 2, 'fence');
        stack(3 * side, 1, ['fence', 1]);
        stack(side, 1, 'flower');
      }
      stack(-3, -1, 'green', 'tree');
      stack(-2, -1, 'green', 'flower');
      stack(-2, 0, 'tree');
      stack(-3, 0, 'flower');
      stack(3, -2, 'green', 'tree');
      stack(2, -2, 'green', 'flower');
      stack(2, -1, 'tree');
      stack(2, 0, 'flower');
      stack(3, 2, 'flower');
    }),

    scene('river', '河湾小桥', 'River', stack => {
      // The river winds from the far right to the near left under the bridge.
      const channel = [[1, 3], [0, 2], [0, 2], [-1, 1], [-1, 1],
        [-1, 1], [-2, 0], [-3, -1], [-3, -2]];
      channel.forEach(([left, right], row) => {
        const z = row - 4;
        for (let x = left; x <= right; x++) {
          if (!z) stack(x, z, 'water', 'bridge');
          else if ((x === -1 && z === 2) || (x === 1 && z === -2)) stack(x, z, 'water', 'boat');
          else stack(x, z, 'water');
        }
      });
      for (const side of [-1, 1]) {
        stack(2 * side, 0, 'green');
        stack(3 * side, 0, ['stairs', side === 1 ? 1 : 3]);
        stack(2 * side, -1, 'green', side === 1 ? 'flower' : 'tree');
        stack(2 * side, 1, 'green', side === 1 ? 'tree' : 'flower');
      }
      stack(-1, -2, 'green', 'flower');
      stack(-1, -3, 'green', 'tree');
      stack(-2, -2, 'tree');
      stack(3, -2, 'green', 'tree');
      stack(3, -3, 'green');
      stack(1, 2, 'green', 'flower');
      stack(0, 3, 'green');
      stack(1, 3, 'tree');
      stack(-3, 2, 'green', 'tree');
      stack(-4, 3, 'flower');
    }),

    scene('castle', '彩色城堡', 'Castle', stack => {
      // A clear path through the gate leads to the tall keep.
      stack(0, 1, 'arch', 'red', 'star');
      stack(0, -2, 'door', 'brick', 'window', 'red', 'flag');
      for (const side of [-1, 1]) {
        stack(side, 1, 'blue', 'brick');
        stack(side, -2, 'brick', 'blue', 'brick');
        stack(2 * side, 1, 'red', 'brick', 'window', 'triangle');
        stack(2 * side, -2, 'red', 'brick', ['window', 1], 'flag');
        stack(2 * side, -1, 'brick', 'blue');
        stack(2 * side, 0, ['arch', 1], 'blue');
        stack(3 * side, 1, 'tree');
        stack(2 * side, 2, 'flower');
      }
    }),

    scene('farm', '风车农场', 'Farm', stack => {
      stack(-3, -2, 'green', 'tree');
      stack(-2, -2, 'green', 'green', 'windmill');
      stack(-1, -2, 'green', 'flower');
      stack(0, -2, 'green', 'windmill');
      stack(-2, -1, 'green');
      for (const x of [2, 3, 4]) {
        stack(x, -3, 'wood', ['stairs', 2]);
        stack(x, -2, 'wood', 'red', ['triangle', 1]);
        stack(x, -1, x === 3 ? 'door' : 'window', 'stairs');
      }
      stack(-3, -1, 'tree');
      for (const x of [-2, -1, 0]) {
        stack(x, 0, 'flower');
        stack(x, 1, 'flower');
        stack(x, 2, 'fence');
      }
      for (const z of [0, 1]) stack(-3, z, ['fence', 1]);
      stack(1, -1, 'fence');
      stack(2, 1, 'flower');
      stack(2, 2, 'fence');
      stack(4, 0, 'tree');
      stack(4, 1, 'flower');
      stack(4, 2, 'fence');
    })
  ];
})();
