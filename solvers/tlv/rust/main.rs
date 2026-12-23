//! Loopback HTTP server for the matched Rust TLV parser (127.0.0.1:8091).
#![forbid(unsafe_code)]

mod parser;

use std::hint::black_box;
use std::io::{ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::process::ExitCode;
use std::time::{Duration, Instant};

fn build_preset(name: &str) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    match name {
        "clean" => {
            for i in 0..32usize {
                out.push(((i % 3) + 1) as u8);
                out.push(((i % 2) + 1) as u8);
                out.push(0);
                out.push(28);
                for j in 0..28usize {
                    out.push(((i * 31 + j * 17 + 7) & 0xff) as u8);
                }
            }
            Some(out)
        }
        "dense" => {
            for i in 0..256usize {
                out.push(((i % 3) + 1) as u8);
                out.push(1);
                out.push(0);
                out.push(4);
                for j in 0..4usize {
                    out.push(((i * 13 + j * 29 + 3) & 0xff) as u8);
                }
            }
            Some(out)
        }
        "fuzz_trunc" => {
            for i in 0..4usize {
                out.push(((i % 3) + 1) as u8);
                out.push(1);
                out.push(0);
                out.push(28);
                for j in 0..28usize {
                    out.push(((i * 31 + j * 17 + 7) & 0xff) as u8);
                }
            }
            out.extend_from_slice(&[1, 1, 2, 0]);
            for j in 0..28usize {
                out.push((j & 0xff) as u8);
            }
            Some(out)
        }
        "fuzz_wrap" => {
            for i in 0..2usize {
                out.push(((i % 3) + 1) as u8);
                out.push(1);
                out.push(0);
                out.push(28);
                for j in 0..28usize {
                    out.push(((i * 31 + j * 17 + 7) & 0xff) as u8);
                }
            }
            out.extend_from_slice(&[2, 1, 0xff, 0xff]);
            for j in 0..28usize {
                out.push((j & 0xff) as u8);
            }
            Some(out)
        }
        "fuzz_tag" => {
            for i in 0..3usize {
                out.push(((i % 3) + 1) as u8);
                out.push(1);
                out.push(0);
                out.push(28);
                for j in 0..28usize {
                    out.push(((i * 31 + j * 17 + 7) & 0xff) as u8);
                }
            }
            out.extend_from_slice(&[4, 0, 0, 16]);
            for j in 0..28usize {
                out.push((j & 0xff) as u8);
            }
            Some(out)
        }
        _ => None,
    }
}

fn err_name(code: u8) -> &'static str {
    match code {
        0 => "ok",
        1 => "truncated_header",
        2 => "bad_tag",
        3 => "frame_too_large",
        4 => "truncated_payload",
        _ => "unknown",
    }
}

fn query_field<'a>(query: &'a str, name: &str) -> Option<&'a str> {
    for part in query.split('&') {
        if let Some((k, v)) = part.split_once('=')
            && k == name
        {
            return Some(v);
        }
    }
    None
}

fn parse_reps(query: &str) -> Option<u32> {
    let raw = query_field(query, "n").unwrap_or("1");
    if raw.is_empty() {
        return None;
    }
    let mut n = 0u32;
    for &b in raw.as_bytes() {
        if !b.is_ascii_digit() {
            return None;
        }
        n = n * 10 + u32::from(b - b'0');
        if n > 10000 {
            return None;
        }
    }
    if n == 0 { None } else { Some(n) }
}

fn handle_parse(query: &str) -> Option<String> {
    let preset = query_field(query, "p")?;
    let buf = build_preset(preset)?;
    let n = parse_reps(query)?;
    let slice = buf.as_slice();

    let start = Instant::now();
    let mut last = parser::ParseSummary {
        ok: false,
        err_code: 0,
        frames: 0,
        payload_bytes: 0,
        checksum: 0,
        offset: 0,
    };
    for _ in 0..n {
        let input = black_box(slice);
        last = black_box(parser::parse_stream(input));
    }
    let micros = start.elapsed().as_micros();
    let status = if last.ok { "ok" } else { "err" };
    Some(format!(
        "{{\"engine\":\"rust\",\"preset\":\"{preset}\",\"status\":\"{status}\",\"err_code\":\"{}\",\"bytes\":{},\"frames\":{},\"payload_bytes\":{},\"checksum\":{},\"offset\":{},\"n\":{n},\"micros\":{micros}}}",
        err_name(last.err_code),
        buf.len(),
        last.frames,
        last.payload_bytes,
        last.checksum,
        last.offset,
    ))
}

fn read_head<'a>(stream: &mut TcpStream, buffer: &'a mut [u8]) -> Option<&'a str> {
    let mut len = 0;
    while len < buffer.len() {
        match stream.read(&mut buffer[len..]) {
            Ok(0) => return None,
            Ok(count) => len += count,
            Err(error) if error.kind() == ErrorKind::Interrupted => continue,
            Err(_) => return None,
        }
        if buffer[..len].windows(4).any(|w| w == b"\r\n\r\n") {
            return std::str::from_utf8(&buffer[..len]).ok();
        }
    }
    None
}

fn respond(stream: &mut TcpStream, status: &str, body: &str) {
    let resp = format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(resp.as_bytes());
}

fn handle(mut stream: TcpStream) {
    let timeout = Some(Duration::from_secs(5));
    let _ = stream.set_read_timeout(timeout);
    let _ = stream.set_write_timeout(timeout);
    let mut buffer = [0u8; 4096];
    let Some(head) = read_head(&mut stream, &mut buffer) else {
        return;
    };
    let Some((target, _)) = head.strip_prefix("GET ").and_then(|r| r.split_once(' ')) else {
        respond(&mut stream, "405 Method Not Allowed", "{\"error\":\"get_only\"}");
        return;
    };
    let (path, query) = target.split_once('?').unwrap_or((target, ""));
    if path == "/info" {
        respond(&mut stream, "200 OK", "{\"engine\":\"rust\",\"bench\":\"tlv\"}");
    } else if path == "/parse" {
        match handle_parse(query) {
            Some(body) => respond(&mut stream, "200 OK", &body),
            None => respond(&mut stream, "400 Bad Request", "{\"error\":\"bad_query\"}"),
        }
    } else {
        respond(&mut stream, "404 Not Found", "{\"error\":\"not_found\"}");
    }
}

fn serve(listener: TcpListener) -> ExitCode {
    for stream in listener.incoming() {
        match stream {
            Ok(stream) => handle(stream),
            Err(error) => match error.kind() {
                ErrorKind::Interrupted | ErrorKind::ConnectionAborted => continue,
                _ => std::thread::sleep(Duration::from_millis(250)),
            },
        }
    }
    ExitCode::SUCCESS
}

fn main() -> ExitCode {
    let listener = match TcpListener::bind("127.0.0.1:8091") {
        Ok(l) => l,
        Err(_) => return ExitCode::FAILURE,
    };
    for _ in 1..4 {
        let worker = match listener.try_clone() {
            Ok(w) => w,
            Err(_) => return ExitCode::FAILURE,
        };
        drop(std::thread::spawn(move || serve(worker)));
    }
    serve(listener)
}
