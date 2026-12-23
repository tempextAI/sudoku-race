//! Zero-copy binary TLV wire frame & checksum parser (matched to Rattle).
#![forbid(unsafe_code)]

pub struct ParseSummary {
    pub ok: bool,
    pub err_code: u8,
    pub frames: usize,
    pub payload_bytes: usize,
    pub checksum: u32,
    pub offset: usize,
}

#[inline]
fn mix(hash: u32, byte: u8) -> u32 {
    let x = u64::from(hash ^ u32::from(byte));
    ((x * 16777619u64) & 0xffff_ffffu64) as u32
}

/// Parse a Tempext TLV v1 wire stream with zero heap allocation.
/// Error codes: 0 = ok, 1 = truncated_header, 2 = bad_tag, 3 = frame_too_large, 4 = truncated_payload.
#[inline(never)]
pub fn parse_stream(buf: &[u8]) -> ParseSummary {
    let total = buf.len();
    let mut pos: usize = 0;
    let mut frames: usize = 0;
    let mut payload_bytes: usize = 0;
    let mut hash: u32 = 2166136261u32;

    while pos < total {
        let rem = total - pos;
        if rem < 4 {
            return ParseSummary {
                ok: false,
                err_code: 1,
                frames,
                payload_bytes,
                checksum: hash,
                offset: pos,
            };
        }
        let tag = buf[pos];
        let flags = buf[pos + 1];
        let len_hi = usize::from(buf[pos + 2]);
        let len_lo = usize::from(buf[pos + 3]);
        let frame_len = len_hi * 256 + len_lo;

        if tag == 0 || tag > 3 {
            return ParseSummary {
                ok: false,
                err_code: 2,
                frames,
                payload_bytes,
                checksum: hash,
                offset: pos,
            };
        }
        if frame_len > 1024 {
            return ParseSummary {
                ok: false,
                err_code: 3,
                frames,
                payload_bytes,
                checksum: hash,
                offset: pos,
            };
        }
        if frame_len > rem - 4 {
            return ParseSummary {
                ok: false,
                err_code: 4,
                frames,
                payload_bytes,
                checksum: hash,
                offset: pos,
            };
        }

        hash = mix(hash, tag);
        hash = mix(hash, flags);
        hash = mix(hash, buf[pos + 2]);
        hash = mix(hash, buf[pos + 3]);

        let payload_start = pos + 4;
        let mut j: usize = 0;
        while j < frame_len {
            hash = mix(hash, buf[payload_start + j]);
            j += 1;
        }

        frames += 1;
        payload_bytes += frame_len;
        pos = payload_start + frame_len;
    }

    ParseSummary {
        ok: true,
        err_code: 0,
        frames,
        payload_bytes,
        checksum: hash,
        offset: pos,
    }
}
