// Loopback HTTP server for the matched Go TLV parser (127.0.0.1:8093).
package main

import (
	"bytes"
	"fmt"
	"io"
	"net"
	"os"
	"runtime"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

const listenAddr = "127.0.0.1:8093"

var sinkSum atomic.Uint64

func buildPreset(name string) ([]byte, bool) {
	switch name {
	case "clean":
		out := make([]byte, 0, 1024)
		for i := 0; i < 32; i++ {
			out = append(out, byte((i%3)+1), byte((i%2)+1), 0, 28)
			for j := 0; j < 28; j++ {
				out = append(out, byte((i*31+j*17+7)&0xff))
			}
		}
		return out, true
	case "dense":
		out := make([]byte, 0, 2048)
		for i := 0; i < 256; i++ {
			out = append(out, byte((i%3)+1), 1, 0, 4)
			for j := 0; j < 4; j++ {
				out = append(out, byte((i*13+j*29+3)&0xff))
			}
		}
		return out, true
	case "fuzz_trunc":
		out := make([]byte, 0, 160)
		for i := 0; i < 4; i++ {
			out = append(out, byte((i%3)+1), 1, 0, 28)
			for j := 0; j < 28; j++ {
				out = append(out, byte((i*31+j*17+7)&0xff))
			}
		}
		out = append(out, 1, 1, 2, 0)
		for j := 0; j < 28; j++ {
			out = append(out, byte(j&0xff))
		}
		return out, true
	case "fuzz_wrap":
		out := make([]byte, 0, 96)
		for i := 0; i < 2; i++ {
			out = append(out, byte((i%3)+1), 1, 0, 28)
			for j := 0; j < 28; j++ {
				out = append(out, byte((i*31+j*17+7)&0xff))
			}
		}
		out = append(out, 2, 1, 0xff, 0xff)
		for j := 0; j < 28; j++ {
			out = append(out, byte(j&0xff))
		}
		return out, true
	case "fuzz_tag":
		out := make([]byte, 0, 128)
		for i := 0; i < 3; i++ {
			out = append(out, byte((i%3)+1), 1, 0, 28)
			for j := 0; j < 28; j++ {
				out = append(out, byte((i*31+j*17+7)&0xff))
			}
		}
		out = append(out, 4, 0, 0, 16)
		for j := 0; j < 28; j++ {
			out = append(out, byte(j&0xff))
		}
		return out, true
	default:
		return nil, false
	}
}

func errName(code uint8) string {
	switch code {
	case 0:
		return "ok"
	case 1:
		return "truncated_header"
	case 2:
		return "bad_tag"
	case 3:
		return "frame_too_large"
	case 4:
		return "truncated_payload"
	default:
		return "unknown"
	}
}

func queryField(query, name string) (string, bool) {
	for query != "" {
		part := query
		if idx := strings.IndexByte(query, '&'); idx >= 0 {
			part = query[:idx]
			query = query[idx+1:]
		} else {
			query = ""
		}
		if eq := strings.IndexByte(part, '='); eq >= 0 && part[:eq] == name {
			return part[eq+1:], true
		}
	}
	return "", false
}

func parseReps(query string) (int, bool) {
	val, ok := queryField(query, "n")
	if !ok {
		return 1, true
	}
	if val == "" {
		return 0, false
	}
	n := 0
	for i := 0; i < len(val); i++ {
		c := val[i]
		if c < '0' || c > '9' {
			return 0, false
		}
		n = n*10 + int(c-'0')
		if n > 10000 {
			return 0, false
		}
	}
	if n == 0 {
		return 0, false
	}
	return n, true
}

func handleParse(query string) (string, bool) {
	preset, ok := queryField(query, "p")
	if !ok {
		return "", false
	}
	buf, ok := buildPreset(preset)
	if !ok {
		return "", false
	}
	n, ok := parseReps(query)
	if !ok {
		return "", false
	}

	start := time.Now()
	var last ParseSummary
	var acc uint64
	for i := 0; i < n; i++ {
		last = parseStream(buf)
		acc += uint64(last.Checksum)
	}
	micros := time.Since(start).Microseconds()
	sinkSum.Store(acc)
	if micros < 0 {
		micros = 0
	}

	status := "err"
	if last.OK {
		status = "ok"
	}
	return fmt.Sprintf(
		`{"engine":"go","preset":"%s","status":"%s","err_code":"%s","bytes":%d,"frames":%d,"payload_bytes":%d,"checksum":%d,"offset":%d,"n":%d,"micros":%d}`,
		preset, status, errName(last.ErrCode), len(buf), last.Frames, last.PayloadBytes, last.Checksum, last.Offset, n, micros,
	), true
}

func respond(conn net.Conn, status, body string) {
	var b strings.Builder
	b.Grow(160 + len(body))
	b.WriteString("HTTP/1.1 ")
	b.WriteString(status)
	b.WriteString("\r\nContent-Type: application/json\r\nContent-Length: ")
	b.WriteString(strconv.Itoa(len(body)))
	b.WriteString("\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n")
	b.WriteString(body)
	_, _ = io.WriteString(conn, b.String())
}

func handleConn(conn net.Conn) {
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(60 * time.Second))
	if tcp, ok := conn.(*net.TCPConn); ok {
		_ = tcp.SetNoDelay(true)
	}
	var buf [4096]byte
	total := 0
	complete := false
	for total < len(buf) {
		n, err := conn.Read(buf[total:])
		if n > 0 {
			total += n
			if bytes.Contains(buf[:total], []byte("\r\n\r\n")) {
				complete = true
				break
			}
		}
		if err != nil {
			break
		}
	}
	if !complete {
		return
	}
	head := string(buf[:total])
	if !strings.HasPrefix(head, "GET ") {
		respond(conn, "405 Method Not Allowed", `{"error":"get_only"}`)
		return
	}
	rest := head[4:]
	sp := strings.IndexByte(rest, ' ')
	if sp < 0 {
		respond(conn, "400 Bad Request", `{"error":"bad_request"}`)
		return
	}
	target := rest[:sp]
	path := target
	query := ""
	if qm := strings.IndexByte(target, '?'); qm >= 0 {
		path = target[:qm]
		query = target[qm+1:]
	}
	switch path {
	case "/info":
		respond(conn, "200 OK", `{"engine":"go","bench":"tlv"}`)
	case "/parse":
		if body, ok := handleParse(query); ok {
			respond(conn, "200 OK", body)
		} else {
			respond(conn, "400 Bad Request", `{"error":"bad_query"}`)
		}
	default:
		respond(conn, "404 Not Found", `{"error":"not_found"}`)
	}
}

func main() {
	runtime.GOMAXPROCS(4)
	ln, err := net.Listen("tcp", listenAddr)
	if err != nil {
		fmt.Fprintf(os.Stderr, "listen %s failed: %v\n", listenAddr, err)
		os.Exit(1)
	}
	for {
		conn, err := ln.Accept()
		if err != nil {
			continue
		}
		go handleConn(conn)
	}
}
