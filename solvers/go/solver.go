// Checked Sudoku API. The checker does not depend on the search masks.
package main

// Record one (unit, digit) pair. The 10 slots per unit leave digit zero unused.
func mark(seen *[90]uint8, slot int) bool {
	if seen[slot] != 0 {
		return false
	}
	seen[slot] = 1
	return true
}

// Check range, clues and uniqueness in one pass over the grid.
func isSolution(puzzle *Grid, grid *Grid) bool {
	var rows [90]uint8
	var columns [90]uint8
	var boxes [90]uint8
	for i := 0; i < 81; i++ {
		value := grid[i]
		if value == 0 || value > 9 {
			return false
		}
		given := puzzle[i]
		if given != 0 && given != value {
			return false
		}
		digit := int(value)
		if !mark(&rows, (i/9)*10+digit) {
			return false
		}
		if !mark(&columns, (i%9)*10+digit) {
			return false
		}
		region := (i/27)*3 + (i%9)/3
		if !mark(&boxes, region*10+digit) {
			return false
		}
	}
	return true
}

// Only a returned grid carries a guarantee. A missing answer does not prove impossibility.
//go:noinline
func solvePuzzle(puzzle Grid, ignoreBoxes bool) (Grid, bool) {
	grid := puzzle
	if fill(&grid, ignoreBoxes) && isSolution(&puzzle, &grid) {
		return grid, true
	}
	return Grid{}, false
}

// No final checker. Used only for Bug hunt and isolated search measurements.
//go:noinline
func searchOnly(puzzle Grid, ignoreBoxes bool) (Grid, bool) {
	grid := puzzle
	if fill(&grid, ignoreBoxes) {
		return grid, true
	}
	return Grid{}, false
}
