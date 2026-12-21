// Loopback HTTP server for the matched Go Sudoku solver (127.0.0.1:8083).
// Pure Go standard library (CGO_ENABLED=0); compiles to a static x86_64-linux ELF.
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

const listenAddr = "127.0.0.1:8083"

var sinkCheck atomic.Uint64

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

func parseFlag(query, name string, def bool) (bool, bool) {
	val, ok := queryField(query, name)
	if !ok {
		return def, true
	}
	if val == "0" {
		return false, true
	}
	if val == "1" {
		return true, true
	}
	return false, false
}

func parseReps(query string) (int, bool) {
	val, ok := queryField(query, "n")
	if !ok {
		return 1, true
	}
	if val == "" {
		return 0, false
	}
	count := 0
	for i := 0; i < len(val); i++ {
		c := val[i]
		if c < '0' || c > '9' {
			return 0, false
		}
		count = count*10 + int(c-'0')
		if count > 1000 {
			return 0, false
		}
	}
	if count == 0 {
		return 0, false
	}
	return count, true
}

func parseGrid(text string) (Grid, bool) {
	if len(text) != 81 {
		return Grid{}, false
	}
	var cells Grid
	for i := 0; i < 81; i++ {
		c := text[i]
		if c >= '0' && c <= '9' {
			cells[i] = c - '0'
		} else if c == '.' {
			cells[i] = 0
		} else {
			return Grid{}, false
		}
	}
	return cells, true
}

func handleSolve(query string) (string, bool) {
	pStr, ok := queryField(query, "p")
	if !ok {
		return "", false
	}
	puzzle, ok := parseGrid(pStr)
	if !ok {
		return "", false
	}
	checked, ok := parseFlag(query, "c", true)
	if !ok {
		return "", false
	}
	ignoreBoxes, ok := parseFlag(query, "b", false)
	if !ok {
		return "", false
	}
	n, ok := parseReps(query)
	if !ok {
		return "", false
	}

	start := time.Now()
	var answer Grid
	var solved bool
	var acc uint64
	for i := 0; i < n; i++ {
		if checked {
			answer, solved = solvePuzzle(puzzle, ignoreBoxes)
		} else {
			answer, solved = searchOnly(puzzle, ignoreBoxes)
		}
		if solved {
			acc += uint64(answer[0])
		}
	}
	micros := time.Since(start).Microseconds()
	sinkCheck.Store(acc)
	if micros < 0 {
		micros = 0
	}

	var b strings.Builder
	b.Grow(192)
	b.WriteString(`{"engine":"go",`)
	if solved {
		b.WriteString(`"status":"solved","grid":"`)
		for i := 0; i < 81; i++ {
			b.WriteByte('0' + answer[i])
		}
		b.WriteByte('"')
	} else {
		b.WriteString(`"status":"none"`)
	}
	b.WriteString(`,"checked":`)
	b.WriteString(strconv.FormatBool(checked))
	b.WriteString(`,"n":`)
	b.WriteString(strconv.Itoa(n))
	b.WriteString(`,"micros":`)
	b.WriteString(strconv.FormatInt(micros, 10))
	b.WriteByte('}')
	return b.String(), true
}

func respond(conn net.Conn, status, kind, body string) {
	var b strings.Builder
	b.Grow(160 + len(body))
	b.WriteString("HTTP/1.1 ")
	b.WriteString(status)
	b.WriteString("\r\nContent-Type: ")
	b.WriteString(kind)
	b.WriteString("\r\nContent-Length: ")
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
		respond(conn, "405 Method Not Allowed", "text/plain", "Only GET is supported")
		return
	}
	rest := head[4:]
	sp := strings.IndexByte(rest, ' ')
	if sp < 0 {
		respond(conn, "400 Bad Request", "text/plain", "Bad request")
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
		respond(conn, "200 OK", "application/json", `{"engine":"go","lang":"Go"}`)
	case "/solve":
		if body, ok := handleSolve(query); ok {
			respond(conn, "200 OK", "application/json", body)
		} else {
			respond(conn, "400 Bad Request", "application/json", `{"error":"bad_query"}`)
		}
	default:
		respond(conn, "404 Not Found", "application/json", `{"error":"not_found"}`)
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
