//! Backtracking with one occupancy mask per row, column and box, in that order.
//! Bits 1 through 9 represent digits. The HTTP demo can deliberately ignore boxes.

#[inline]
fn available(used: &[u16; 27], cell: usize, ignore_boxes: bool) -> u16 {
    let row = used[cell / 9];
    let column = used[9 + cell % 9];
    let region = if ignore_boxes {
        0
    } else {
        used[18 + cell / 27 * 3 + cell % 9 / 3]
    };
    0x3fe & !(row | column | region)
}

/// Set an available digit or undo that same move. Never toggle an occupied clue.
#[inline]
fn toggle(used: &mut [u16; 27], cell: usize, bit: u16, ignore_boxes: bool) {
    used[cell / 9] ^= bit;
    used[9 + cell % 9] ^= bit;
    if !ignore_boxes {
        used[18 + cell / 27 * 3 + cell % 9 / 3] ^= bit;
    }
}

/// Pick a cell with few choices. A forced move needs no further comparison.
fn search(grid: &mut [u8; 81], used: &mut [u16; 27], ignore_boxes: bool) -> bool {
    let mut best = 81;
    let mut choices: u16 = 0;
    let mut fewest = 10;
    let mut i = 0;
    while i < 81 {
        if grid[i] == 0 {
            let mask = available(used, i, ignore_boxes);
            if mask == 0 {
                return false;
            }
            let count = mask.count_ones();
            if count < fewest {
                best = i;
                choices = mask;
                fewest = count;
                if count == 1 {
                    break;
                }
            }
        }
        i += 1;
    }
    if best >= 81 {
        return true;
    }
    while choices > 0 {
        let value = choices.trailing_zeros();
        let bit = 1u16 << value;
        choices &= choices - 1;
        grid[best] = value as u8;
        toggle(used, best, bit, ignore_boxes);
        if search(grid, used, ignore_boxes) {
            return true;
        }
        toggle(used, best, bit, ignore_boxes);
    }
    grid[best] = 0;
    false
}

pub fn fill(grid: &mut [u8; 81], ignore_boxes: bool) -> bool {
    let mut used = [0u16; 27];
    let mut i = 0;
    while i < 81 {
        let value = grid[i];
        if value > 9 {
            return false;
        }
        if value != 0 {
            let bit = 1u16 << value;
            if available(&used, i, ignore_boxes) & bit == 0 {
                return false;
            }
            toggle(&mut used, i, bit, ignore_boxes);
        }
        i += 1;
    }
    search(grid, &mut used, ignore_boxes)
}
