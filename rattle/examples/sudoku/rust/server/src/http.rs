//! Loopback HTTP adapter. Keep request parsing and formatting outside the timed region.
use crate::page;
use std::hint::black_box;
use std::io::{ErrorKind, Read, Write};
use std::net::TcpStream;
use std::time::{Duration, Instant};

/// Only accept a complete GET header within the fixed buffer.
fn read_head<'a>(stream: &mut TcpStream, buffer: &'a mut [u8]) -> Option<&'a str> {
    let mut len = 0;
    // Check each possible terminator once, including those split across reads.
    let mut end = 4;
    while len < buffer.len() {
        match stream.read(&mut buffer[len..]) {
            Ok(0) => return None,
            Ok(count) => len += count,
            Err(error) if error.kind() == ErrorKind::Interrupted => continue,
            Err(_) => return None,
        }
        while end <= len {
            if buffer[..end].ends_with(b"\r\n\r\n") {
                return std::str::from_utf8(&buffer[..end]).ok();
            }
            end += 1;
        }
    }
    None
}

fn origin_header(head: &str) -> Option<String> {
    let mut origin = String::new();
    for line in head.split("\r\n").skip(1) {
        let (key, value) = match line.split_once(':') {
            Some(pair) => pair,
            None => continue,
        };
        if !key.eq_ignore_ascii_case("origin") {
            continue;
        }
        let value = value.trim();
        if value != "http://localhost:8080"
            && value != "http://localhost:8081"
            && value != "http://127.0.0.1:8080"
            && value != "http://127.0.0.1:8081"
        {
            return None;
        }
        origin = format!("Access-Control-Allow-Origin: {}\r\n", value);
    }
    Some(origin)
}

fn field<'a>(query: &'a str, name: &str) -> Option<&'a str> {
    for part in query.split('&') {
        let (key, value) = match part.split_once('=') {
            Some(pair) => pair,
            None => continue,
        };
        if key == name {
            return Some(value);
        }
    }
    None
}

fn flag(query: &str, key: &str, default: bool) -> Option<bool> {
    let value = match field(query, key) {
        Some(value) => value,
        None => return Some(default),
    };
    if value == "0" {
        Some(false)
    } else if value == "1" {
        Some(true)
    } else {
        None
    }
}

fn repetitions(query: &str) -> Option<u32> {
    let mut count = 0u32;
    for &digit in field(query, "n").unwrap_or("1").as_bytes() {
        if !digit.is_ascii_digit() {
            return None;
        }
        count = count * 10 + (digit - b'0') as u32;
        if count > 1000 {
            return None;
        }
    }
    if count == 0 { None } else { Some(count) }
}

fn grid(text: &str) -> Option<[u8; 81]> {
    let bytes = text.as_bytes();
    if bytes.len() != 81 {
        return None;
    }
    let mut cells = [0u8; 81];
    for i in 0..81 {
        let c = bytes[i];
        if c.is_ascii_digit() {
            cells[i] = c - b'0';
        } else if c != b'.' {
            return None;
        }
    }
    Some(cells)
}

fn solve(query: &str) -> Option<String> {
    let puzzle = grid(field(query, "p")?)?;
    let checked = flag(query, "c", true)?;
    let ignore_boxes = flag(query, "b", false)?;
    let n = repetitions(query)?;
    let start = Instant::now();
    let mut answer = None;
    for _ in 0..n {
        let input = black_box(&puzzle);
        answer = black_box(if checked {
            sudoku::solve(input, ignore_boxes)
        } else {
            sudoku::search_only(input, ignore_boxes)
        });
    }
    let micros = start.elapsed().as_micros();
    let result = match answer {
        Some(cells) => {
            let mut digits = String::with_capacity(81);
            for &cell in &cells {
                digits.push((b'0' + cell) as char);
            }
            format!("\"status\":\"solved\",\"grid\":\"{}\"", digits)
        }
        None => String::from("\"status\":\"none\""),
    };
    Some(format!(
        "{{\"engine\":\"rust\",{},\"checked\":{},\"n\":{},\"micros\":{}}}",
        result, checked, n, micros
    ))
}

fn check(query: &str) -> Option<String> {
    let puzzle = grid(field(query, "p")?)?;
    let answer = grid(field(query, "g")?)?;
    let status = if sudoku::is_solution(&puzzle, &answer) {
        "valid"
    } else {
        "invalid"
    };
    Some(format!("{{\"status\":\"{}\"}}", status))
}

fn respond(stream: &mut TcpStream, origin: &str, status: &str, kind: &str, body: &str) {
    let head = format!(
        "HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\n{}Cache-Control: no-store\r\nConnection: close\r\n\r\n",
        status,
        kind,
        body.len(),
        origin
    );
    if stream.write_all(head.as_bytes()).is_err() || stream.write_all(body.as_bytes()).is_err() {
        eprintln!("Could not send the complete HTTP response");
    }
}

pub fn handle(mut stream: TcpStream) {
    let timeout = Some(Duration::from_secs(5));
    if stream.set_read_timeout(timeout).is_err() || stream.set_write_timeout(timeout).is_err() {
        return;
    }
    let mut buffer = [0u8; 8192];
    let head = match read_head(&mut stream, &mut buffer) {
        Some(head) => head,
        None => return,
    };
    let origin = match origin_header(head) {
        Some(header) => header,
        None => return respond(&mut stream, "", "403 Forbidden", "text/plain", ""),
    };
    let target = match head
        .strip_prefix("GET ")
        .and_then(|rest| rest.split_once(' '))
    {
        Some((target, _)) => target,
        None => {
            return respond(
                &mut stream,
                &origin,
                "400 Bad Request",
                "text/plain",
                "Only GET is supported",
            );
        }
    };
    let (path, query) = target.split_once('?').unwrap_or((target, ""));
    let result = if path == "/" {
        return respond(
            &mut stream,
            &origin,
            "200 OK",
            "text/html; charset=utf-8",
            page::PAGE,
        );
    } else if path == "/info" {
        Some(String::from("{\"engine\":\"rust\"}"))
    } else if path == "/solve" {
        solve(query)
    } else if path == "/check" {
        check(query)
    } else {
        return respond(
            &mut stream,
            &origin,
            "404 Not Found",
            "text/plain",
            "Not found",
        );
    };
    match result {
        Some(body) => respond(&mut stream, &origin, "200 OK", "application/json", &body),
        None => respond(
            &mut stream,
            &origin,
            "400 Bad Request",
            "application/json",
            "{\"status\":\"error\",\"message\":\"Invalid request\"}",
        ),
    }
}
