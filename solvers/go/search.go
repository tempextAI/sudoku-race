// Backtracking with one occupancy mask per row, column and box, in that order.
// Bits 1 through 9 represent digits. The HTTP demo can deliberately ignore boxes.
package main

import "math/bits"

type Grid [81]uint8
type Used [27]uint16

func available(used *Used, cell int, ignoreBoxes bool) uint16 {
	row := used[cell/9]
	column := used[9+cell%9]
	var region uint16
	if !ignoreBoxes {
		region = used[18+(cell/27)*3+(cell%9)/3]
	}
	return 0x3fe & ^(row | column | region)
}

// Set an available digit or undo that same move. Never toggle an occupied clue.
func toggle(used *Used, cell int, bit uint16, ignoreBoxes bool) {
	used[cell/9] ^= bit
	used[9+cell%9] ^= bit
	if !ignoreBoxes {
		used[18+(cell/27)*3+(cell%9)/3] ^= bit
	}
}

// Pick a cell with few choices. A forced move needs no further comparison.
func search(grid *Grid, used *Used, ignoreBoxes bool) bool {
	best := 81
	var choices uint16
	fewest := 10
	for i := 0; i < 81; i++ {
		if grid[i] == 0 {
			mask := available(used, i, ignoreBoxes)
			if mask == 0 {
				return false
			}
			count := bits.OnesCount16(mask)
			if count < fewest {
				best = i
				choices = mask
				fewest = count
				if count == 1 {
					break
				}
			}
		}
	}
	if best >= 81 {
		return true
	}
	for choices > 0 {
		value := bits.TrailingZeros16(choices)
		bit := uint16(1) << value
		choices &= choices - 1
		grid[best] = uint8(value)
		toggle(used, best, bit, ignoreBoxes)
		if search(grid, used, ignoreBoxes) {
			return true
		}
		toggle(used, best, bit, ignoreBoxes)
	}
	grid[best] = 0
	return false
}

func fill(grid *Grid, ignoreBoxes bool) bool {
	var used Used
	for i := 0; i < 81; i++ {
		value := grid[i]
		if value > 9 {
			return false
		}
		if value != 0 {
			bit := uint16(1) << value
			if available(&used, i, ignoreBoxes)&bit == 0 {
				return false
			}
			toggle(&used, i, bit, ignoreBoxes)
		}
	}
	return search(grid, &used, ignoreBoxes)
}
