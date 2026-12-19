//! Loopback server. Each worker calls the local Sudoku library.
use std::io::ErrorKind;
use std::net::TcpListener;
use std::process::ExitCode;
use std::time::Duration;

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
            Err(error) => match error.kind() {
                ErrorKind::Interrupted | ErrorKind::ConnectionAborted => continue,
                _ => {
                    // Keep the worker alive without spinning on resource exhaustion.
                    eprintln!("Accept failed, retrying: {}", error);
                    std::thread::sleep(Duration::from_millis(250));
                }
            },
        }
    }
    ExitCode::SUCCESS
}
