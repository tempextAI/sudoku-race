// Backtracking with one occupancy mask per row, column and box, in that order.
// Bits 1 through 9 represent digits. The HTTP demo can deliberately ignore boxes.
#pragma once

#include <array>
#include <bit>
#include <cstddef>
#include <cstdint>

namespace sudoku {

using Grid = std::array<uint8_t, 81>;
using Used = std::array<uint16_t, 27>;

inline uint16_t available(const Used& used, size_t cell, bool ignore_boxes) noexcept {
    const uint16_t row = used[cell / 9];
    const uint16_t column = used[9 + cell % 9];
    const uint16_t region = ignore_boxes ? uint16_t{0}
                                         : used[18 + (cell / 27) * 3 + (cell % 9) / 3];
    return static_cast<uint16_t>(0x3feu & ~(row | column | region));
}

// Set an available digit or undo that same move. Never toggle an occupied clue.
inline void toggle(Used& used, size_t cell, uint16_t bit, bool ignore_boxes) noexcept {
    used[cell / 9] ^= bit;
    used[9 + cell % 9] ^= bit;
    if (!ignore_boxes) {
        used[18 + (cell / 27) * 3 + (cell % 9) / 3] ^= bit;
    }
}

// Pick a cell with few choices. A forced move needs no further comparison.
inline bool search(Grid& grid, Used& used, bool ignore_boxes) noexcept {
    size_t best = 81;
    uint16_t choices = 0;
    int fewest = 10;
    for (size_t i = 0; i < 81; ++i) {
        if (grid[i] == 0) {
            const uint16_t mask = available(used, i, ignore_boxes);
            if (mask == 0) {
                return false;
            }
            const int count = std::popcount(mask);
            if (count < fewest) {
                best = i;
                choices = mask;
                fewest = count;
                if (count == 1) {
                    break;
                }
            }
        }
    }
    if (best >= 81) {
        return true;
    }
    while (choices > 0) {
        const unsigned value = static_cast<unsigned>(std::countr_zero(choices));
        const uint16_t bit = static_cast<uint16_t>(uint16_t{1} << value);
        choices = static_cast<uint16_t>(choices & (choices - 1));
        grid[best] = static_cast<uint8_t>(value);
        toggle(used, best, bit, ignore_boxes);
        if (search(grid, used, ignore_boxes)) {
            return true;
        }
        toggle(used, best, bit, ignore_boxes);
    }
    grid[best] = 0;
    return false;
}

inline bool fill(Grid& grid, bool ignore_boxes) noexcept {
    Used used{};
    for (size_t i = 0; i < 81; ++i) {
        const uint8_t value = grid[i];
        if (value > 9) {
            return false;
        }
        if (value != 0) {
            const uint16_t bit = static_cast<uint16_t>(uint16_t{1} << value);
            if ((available(used, i, ignore_boxes) & bit) == 0) {
                return false;
            }
            toggle(used, i, bit, ignore_boxes);
        }
    }
    return search(grid, used, ignore_boxes);
}

}  // namespace sudoku
