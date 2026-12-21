// Loopback HTTP server for the matched C++23 Sudoku solver (127.0.0.1:8082).
// Pure POSIX sockets + C++23 stdlib; compiles to a static x86_64-linux-musl ELF.
#include "solver.hpp"

#include <arpa/inet.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <sys/socket.h>
#include <unistd.h>

#include <chrono>
#include <csignal>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <optional>
#include <string>
#include <string_view>
#include <thread>
#include <vector>

namespace {

constexpr uint16_t kPort = 8082;
constexpr int kWorkers = 4;

template <typename T>
inline void do_not_optimize(T& value) noexcept {
    asm volatile("" : "+m"(value) : : "memory");
}

void write_all(int fd, std::string_view data) noexcept {
    size_t sent = 0;
    while (sent < data.size()) {
        const ssize_t n = ::send(fd, data.data() + sent, data.size() - sent, MSG_NOSIGNAL);
        if (n <= 0) {
            return;
        }
        sent += static_cast<size_t>(n);
    }
}

void respond(int fd, std::string_view status, std::string_view kind, std::string_view body) {
    std::string resp;
    resp.reserve(160 + body.size());
    resp.append("HTTP/1.1 ");
    resp.append(status);
    resp.append("\r\nContent-Type: ");
    resp.append(kind);
    resp.append("\r\nContent-Length: ");
    resp.append(std::to_string(body.size()));
    resp.append("\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n");
    resp.append(body);
    write_all(fd, resp);
}

std::optional<std::string_view> query_field(std::string_view query, std::string_view name) noexcept {
    size_t pos = 0;
    while (pos <= query.size()) {
        const size_t amp = query.find('&', pos);
        const std::string_view part =
            amp == std::string_view::npos ? query.substr(pos) : query.substr(pos, amp - pos);
        const size_t eq = part.find('=');
        if (eq != std::string_view::npos && part.substr(0, eq) == name) {
            return part.substr(eq + 1);
        }
        if (amp == std::string_view::npos) {
            break;
        }
        pos = amp + 1;
    }
    return std::nullopt;
}

std::optional<bool> parse_flag(std::string_view query, std::string_view name, bool def) noexcept {
    const auto val = query_field(query, name);
    if (!val) return def;
    if (*val == "0") return false;
    if (*val == "1") return true;
    return std::nullopt;
}

std::optional<uint32_t> parse_reps(std::string_view query) noexcept {
    const auto val = query_field(query, "n");
    const std::string_view s = val.value_or("1");
    if (s.empty()) return std::nullopt;
    uint32_t count = 0;
    for (char c : s) {
        if (c < '0' || c > '9') return std::nullopt;
        count = count * 10u + static_cast<uint32_t>(c - '0');
        if (count > 1000u) return std::nullopt;
    }
    return count == 0 ? std::nullopt : std::optional<uint32_t>{count};
}

std::optional<sudoku::Grid> parse_grid(std::string_view text) noexcept {
    if (text.size() != 81) return std::nullopt;
    sudoku::Grid cells{};
    for (size_t i = 0; i < 81; ++i) {
        const char c = text[i];
        if (c >= '0' && c <= '9') {
            cells[i] = static_cast<uint8_t>(c - '0');
        } else if (c == '.') {
            cells[i] = 0;
        } else {
            return std::nullopt;
        }
    }
    return cells;
}

std::optional<std::string> handle_solve(std::string_view query) {
    const auto p_str = query_field(query, "p");
    if (!p_str) return std::nullopt;
    auto puzzle_opt = parse_grid(*p_str);
    if (!puzzle_opt) return std::nullopt;
    const auto checked_opt = parse_flag(query, "c", true);
    const auto bug_opt = parse_flag(query, "b", false);
    const auto n_opt = parse_reps(query);
    if (!checked_opt || !bug_opt || !n_opt) return std::nullopt;

    sudoku::Grid puzzle = *puzzle_opt;
    const bool checked = *checked_opt;
    const bool ignore_boxes = *bug_opt;
    const uint32_t n = *n_opt;

    const auto start = std::chrono::steady_clock::now();
    std::optional<sudoku::Grid> answer;
    for (uint32_t i = 0; i < n; ++i) {
        do_not_optimize(puzzle);
        answer = checked ? sudoku::solve(puzzle, ignore_boxes)
                         : sudoku::search_only(puzzle, ignore_boxes);
        do_not_optimize(answer);
    }
    const auto micros = std::chrono::duration_cast<std::chrono::microseconds>(
                            std::chrono::steady_clock::now() - start)
                            .count();

    std::string out;
    out.reserve(192);
    out.append(R"({"engine":"cpp",)");
    if (answer) {
        out.append(R"("status":"solved","grid":")");
        for (uint8_t cell : *answer) {
            out.push_back(static_cast<char>('0' + cell));
        }
        out.push_back('"');
    } else {
        out.append(R"("status":"none")");
    }
    out.append(R"(,"checked":)");
    out.append(checked ? "true" : "false");
    out.append(R"(,"n":)");
    out.append(std::to_string(n));
    out.append(R"(,"micros":)");
    out.append(std::to_string(micros < 0 ? 0 : micros));
    out.push_back('}');
    return out;
}

void handle_conn(int fd) {
    timeval tv{};
    tv.tv_sec = 5;
    ::setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
    ::setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
    int one = 1;
    ::setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof(one));

    char buf[4096];
    size_t len = 0;
    bool complete = false;
    while (len < sizeof(buf)) {
        const ssize_t n = ::recv(fd, buf + len, sizeof(buf) - len, 0);
        if (n <= 0) break;
        len += static_cast<size_t>(n);
        if (std::string_view(buf, len).find("\r\n\r\n") != std::string_view::npos) {
            complete = true;
            break;
        }
    }
    if (!complete) {
        ::close(fd);
        return;
    }

    const std::string_view head(buf, len);
    if (!head.starts_with("GET ")) {
        respond(fd, "405 Method Not Allowed", "text/plain", "Only GET is supported");
        ::close(fd);
        return;
    }
    const size_t sp = head.find(' ', 4);
    if (sp == std::string_view::npos) {
        respond(fd, "400 Bad Request", "text/plain", "Bad request");
        ::close(fd);
        return;
    }
    const std::string_view target = head.substr(4, sp - 4);
    const size_t qm = target.find('?');
    const std::string_view path = qm == std::string_view::npos ? target : target.substr(0, qm);
    const std::string_view query = qm == std::string_view::npos ? std::string_view{} : target.substr(qm + 1);

    if (path == "/info") {
        respond(fd, "200 OK", "application/json", R"({"engine":"cpp","lang":"C++23"})");
    } else if (path == "/solve") {
        if (auto body = handle_solve(query)) {
            respond(fd, "200 OK", "application/json", *body);
        } else {
            respond(fd, "400 Bad Request", "application/json", R"({"error":"bad_query"})");
        }
    } else {
        respond(fd, "404 Not Found", "application/json", R"({"error":"not_found"})");
    }
    ::close(fd);
}

void accept_loop(int listen_fd) {
    while (true) {
        const int fd = ::accept(listen_fd, nullptr, nullptr);
        if (fd < 0) continue;
        handle_conn(fd);
    }
}

}  // namespace

int main() {
    ::signal(SIGPIPE, SIG_IGN);
    const int listen_fd = ::socket(AF_INET, SOCK_STREAM, 0);
    if (listen_fd < 0) {
        std::perror("socket");
        return 1;
    }
    int one = 1;
    ::setsockopt(listen_fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(kPort);
    ::inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);

    if (::bind(listen_fd, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0) {
        std::perror("bind");
        return 1;
    }
    if (::listen(listen_fd, 128) < 0) {
        std::perror("listen");
        return 1;
    }

    std::vector<std::thread> workers;
    workers.reserve(kWorkers - 1);
    for (int i = 1; i < kWorkers; ++i) {
        workers.emplace_back(accept_loop, listen_fd);
    }
    accept_loop(listen_fd);
    return 0;
}
