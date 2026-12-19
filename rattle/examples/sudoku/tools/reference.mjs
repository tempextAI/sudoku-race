import assert from 'node:assert/strict';

// Use sorted strings, not the bit masks or pairwise comparisons used by the solvers.
export function validate(puzzle, grid) {
  assert.match(grid, /^[1-9]{81}$/);
  const rows = grid.match(/.{9}/g);
  const unit = cells => assert.equal([...cells].sort().join(''), '123456789');
  rows.forEach(unit);
  for (let x = 0; x < 9; x++) unit(rows.map(row => row[x]));
  for (let y = 0; y < 9; y += 3) {
    for (let x = 0; x < 9; x += 3) unit(rows.slice(y, y + 3).map(row => row.slice(x, x + 3)).join(''));
  }
  for (let i = 0; i < 81; i++) if (puzzle[i] !== '0') assert.equal(grid[i], puzzle[i]);
}
