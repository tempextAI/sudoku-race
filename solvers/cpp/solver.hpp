// Checked Sudoku API. The checker does not depend on the search masks.
#pragma once

#include "search.hpp"
#include <optional>

namespace sudoku {

// Record one (unit, digit) pair. The 10 slots per unit leave digit zero unused.
inline bool mark(std::array<uint8_t, 90>& seen, size_t slot) noexcept {
    if (seen[slot] != 0) {
        return false;
    }
    seen[slot] = 1;
    return true;
}

// Check range, clues and uniqueness in one pass over the grid.
inline bool is_solution(const Grid& puzzle, const Grid& grid) noexcept {
    std::array<uint8_t, 90> rows{};
    std::array<uint8_t, 90> columns{};
    std::array<uint8_t, 90> boxes{};
    for (size_t i = 0; i < 81; ++i) {
        const uint8_t value = grid[i];
        if (value == 0 || value > 9) {
            return false;
        }
        const uint8_t given = puzzle[i];
        if (given != 0 && given != value) {
            return false;
        }
        const size_t digit = static_cast<size_t>(value);
        if (!mark(rows, (i / 9) * 10 + digit)) {
            return false;
        }
        if (!mark(columns, (i % 9) * 10 + digit)) {
            return false;
        }
        const size_t region = (i / 27) * 3 + (i % 9) / 3;
        if (!mark(boxes, region * 10 + digit)) {
            return false;
        }
    }
    return true;
}

// Only a returned grid carries a guarantee. A missing answer does not prove impossibility.
[[gnu::noinline]] inline std::optional<Grid> solve(const Grid& puzzle, bool ignore_boxes) noexcept {
    Grid grid = puzzle;
    if (fill(grid, ignore_boxes) && is_solution(puzzle, grid)) {
        return grid;
    }
    return std::nullopt;
}

// No final checker. Used only for Bug hunt and isolated search measurements.
[[gnu::noinline]] inline std::optional<Grid> search_only(const Grid& puzzle, bool ignore_boxes) noexcept {
    Grid grid = puzzle;
    if (fill(grid, ignore_boxes)) {
        return grid;
    }
    return std::nullopt;
}

}  // namespace sudoku
