//! Checked Sudoku API. The checker does not depend on the search masks.
mod search;

/// Record one (unit, digit) pair. The 10 slots per unit leave digit zero unused.
#[inline]
fn mark(seen: &mut [u8; 90], slot: usize) -> bool {
    if seen[slot] != 0 {
        return false;
    }
    seen[slot] = 1;
    true
}

/// Check range, clues and uniqueness in one pass over the grid.
pub fn is_solution(puzzle: &[u8; 81], grid: &[u8; 81]) -> bool {
    let mut rows = [0u8; 90];
    let mut columns = [0u8; 90];
    let mut boxes = [0u8; 90];
    let mut i = 0;
    while i < 81 {
        let value = grid[i];
        if value == 0 || value > 9 {
            return false;
        }
        let given = puzzle[i];
        if given != 0 && given != value {
            return false;
        }
        let digit = value as usize;
        if !mark(&mut rows, i / 9 * 10 + digit) {
            return false;
        }
        if !mark(&mut columns, i % 9 * 10 + digit) {
            return false;
        }
        let region = i / 27 * 3 + i % 9 / 3;
        if !mark(&mut boxes, region * 10 + digit) {
            return false;
        }
        i += 1;
    }
    true
}

/// Only a returned grid carries a guarantee. A missing answer does not prove impossibility.
pub fn solve(puzzle: &[u8; 81], ignore_boxes: bool) -> Option<[u8; 81]> {
    let mut grid = *puzzle;
    if search::fill(&mut grid, ignore_boxes) && is_solution(puzzle, &grid) {
        Some(grid)
    } else {
        None
    }
}

/// No final checker. Used only for Bug hunt and isolated search measurements.
pub fn search_only(puzzle: &[u8; 81], ignore_boxes: bool) -> Option<[u8; 81]> {
    let mut grid = *puzzle;
    if search::fill(&mut grid, ignore_boxes) {
        Some(grid)
    } else {
        None
    }
}

#[test]
fn solves_empty_board() {
    let puzzle = [0u8; 81];
    let answer = solve(&puzzle, false);
    assert!(answer.is_some());
    if let Some(mut grid) = answer {
        assert!(is_solution(&puzzle, &grid));
        grid[0] = grid[1];
        assert!(!is_solution(&puzzle, &grid));
        assert!(solve(&grid, false).is_none());
    }
}

#[test]
fn rejects_bad_givens() {
    let mut puzzle = [0u8; 81];
    puzzle[0] = 5;
    puzzle[10] = 5;
    assert!(solve(&puzzle, false).is_none());
    puzzle[10] = 10;
    assert!(search_only(&puzzle, false).is_none());
}
