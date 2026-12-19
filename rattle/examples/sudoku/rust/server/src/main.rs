//! Loopback server. Each worker calls the local Sudoku library.
use std::net::TcpListener;
use std::process::ExitCode;

mod http;
mod page;

fn main() -> ExitCode {
    let listener = match TcpListener::bind("127.0.0.1:8081") {
        Ok(listener) => listener,
        Err(_) => return ExitCode::FAILURE,
    };
    // Four workers bound concurrency and allow spare browser connections.
    for _ in 1..4 {
        let worker = match listener.try_clone() {
            Ok(worker) => worker,
            Err(_) => return ExitCode::FAILURE,
        };
        // Detach the worker; the main thread also serves the listener.
        drop(std::thread::spawn(move || serve(worker)));
    }
    serve(listener)
}

fn serve(listener: TcpListener) -> ExitCode {
    for stream in listener.incoming() {
        match stream {
            Ok(stream) => http::handle(stream),
            Err(_) => return ExitCode::FAILURE,
        }
    }
    ExitCode::SUCCESS
}
