// Zero-copy binary TLV wire frame & checksum parser (matched to Rattle).
package main

type ParseSummary struct {
	OK           bool
	ErrCode      uint8
	Frames       int
	PayloadBytes int
	Checksum     uint32
	Offset       int
}

func mix(hash uint32, b byte) uint32 {
	x := uint64(hash ^ uint32(b))
	return uint32((x * 16777619) & 0xffffffff)
}

// Parse a Tempext TLV v1 wire stream with zero heap allocation.
// Error codes: 0 = ok, 1 = truncated_header, 2 = bad_tag, 3 = frame_too_large, 4 = truncated_payload.
//go:noinline
func parseStream(buf []byte) ParseSummary {
	total := len(buf)
	pos := 0
	frames := 0
	payloadBytes := 0
	var hash uint32 = 2166136261

	for pos < total {
		rem := total - pos
		if rem < 4 {
			return ParseSummary{false, 1, frames, payloadBytes, hash, pos}
		}
		tag := buf[pos]
		flags := buf[pos+1]
		lenHi := int(buf[pos+2])
		lenLo := int(buf[pos+3])
		frameLen := lenHi*256 + lenLo

		if tag == 0 || tag > 3 {
			return ParseSummary{false, 2, frames, payloadBytes, hash, pos}
		}
		if frameLen > 1024 {
			return ParseSummary{false, 3, frames, payloadBytes, hash, pos}
		}
		if frameLen > rem-4 {
			return ParseSummary{false, 4, frames, payloadBytes, hash, pos}
		}

		hash = mix(hash, tag)
		hash = mix(hash, flags)
		hash = mix(hash, buf[pos+2])
		hash = mix(hash, buf[pos+3])

		payloadStart := pos + 4
		for j := 0; j < frameLen; j++ {
			hash = mix(hash, buf[payloadStart+j])
		}

		frames++
		payloadBytes += frameLen
		pos = payloadStart + frameLen
	}

	return ParseSummary{true, 0, frames, payloadBytes, hash, pos}
}
