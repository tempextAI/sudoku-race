// Zero-copy binary TLV wire frame & checksum parser (matched to Rattle).
#pragma once

#include <cstddef>
#include <cstdint>
#include <span>

namespace tlv {

struct ParseSummary {
    bool ok;
    uint8_t err_code;
    size_t frames;
    size_t payload_bytes;
    uint32_t checksum;
    size_t offset;
};

inline uint32_t mix(uint32_t hash, uint8_t byte) noexcept {
    const uint64_t x = static_cast<uint64_t>(hash ^ static_cast<uint32_t>(byte));
    return static_cast<uint32_t>((x * 16777619ull) & 0xffffffffull);
}

// Parse a Tempext TLV v1 wire stream with zero heap allocation.
// Error codes: 0 = ok, 1 = truncated_header, 2 = bad_tag, 3 = frame_too_large, 4 = truncated_payload.
[[gnu::noinline]] inline ParseSummary parse_stream(std::span<const uint8_t> buf) noexcept {
    const size_t total = buf.size();
    size_t pos = 0;
    size_t frames = 0;
    size_t payload_bytes = 0;
    uint32_t hash = 2166136261u;

    while (pos < total) {
        const size_t rem = total - pos;
        if (rem < 4) {
            return {false, 1, frames, payload_bytes, hash, pos};
        }
        const uint8_t tag = buf[pos];
        const uint8_t flags = buf[pos + 1];
        const size_t len_hi = static_cast<size_t>(buf[pos + 2]);
        const size_t len_lo = static_cast<size_t>(buf[pos + 3]);
        const size_t frame_len = len_hi * 256 + len_lo;

        if (tag == 0 || tag > 3) {
            return {false, 2, frames, payload_bytes, hash, pos};
        }
        if (frame_len > 1024) {
            return {false, 3, frames, payload_bytes, hash, pos};
        }
        if (frame_len > rem - 4) {
            return {false, 4, frames, payload_bytes, hash, pos};
        }

        hash = mix(hash, tag);
        hash = mix(hash, flags);
        hash = mix(hash, buf[pos + 2]);
        hash = mix(hash, buf[pos + 3]);

        const size_t payload_start = pos + 4;
        for (size_t j = 0; j < frame_len; ++j) {
            hash = mix(hash, buf[payload_start + j]);
        }

        frames += 1;
        payload_bytes += frame_len;
        pos = payload_start + frame_len;
    }

    return {true, 0, frames, payload_bytes, hash, pos};
}

}  // namespace tlv
