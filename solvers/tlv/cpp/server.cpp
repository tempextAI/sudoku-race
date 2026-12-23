// Loopback HTTP server for the matched C++23 TLV parser (127.0.0.1:8092).
#include "parser.hpp"

#include <arpa/inet.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <sys/socket.h>
#include <unistd.h>

#include <chrono>
#include <csignal>
#include <cstdint>
#include <cstdio>
#include <optional>
#include <string>
#include <string_view>
#include <thread>
#include <vector>

namespace {

constexpr uint16_t kPort = 8092;
constexpr int kWorkers = 4;

template <typename T>
inline void do_not_optimize(T& value) noexcept {
    asm volatile("" : "+m"(value) : : "memory");
}

std::optional<std::vector<uint8_t>> build_preset(std::string_view name) {
    std::vector<uint8_t> out;
    if (name == "clean") {
        out.reserve(1024);
        for (size_t i = 0; i < 32; ++i) {
            out.push_back(static_cast<uint8_t>((i % 3) + 1));
            out.push_back(static_cast<uint8_t>((i % 2) + 1));
            out.push_back(0);
            out.push_back(28);
            for (size_t j = 0; j < 28; ++j) {
                out.push_back(static_cast<uint8_t>((i * 31 + j * 17 + 7) & 0xff));
            }
        }
        return out;
    }
    if (name == "dense") {
        out.reserve(2048);
        for (size_t i = 0; i < 256; ++i) {
            out.push_back(static_cast<uint8_t>((i % 3) + 1));
            out.push_back(1);
            out.push_back(0);
            out.push_back(4);
            for (size_t j = 0; j < 4; ++j) {
                out.push_back(static_cast<uint8_t>((i * 13 + j * 29 + 3) & 0xff));
            }
        }
        return out;
    }
    if (name == "fuzz_trunc") {
        for (size_t i = 0; i < 4; ++i) {
            out.push_back(static_cast<uint8_t>((i % 3) + 1));
            out.push_back(1);
            out.push_back(0);
            out.push_back(28);
            for (size_t j = 0; j < 28; ++j) {
                out.push_back(static_cast<uint8_t>((i * 31 + j * 17 + 7) & 0xff));
            }
        }
        out.insert(out.end(), {1, 1, 2, 0});
        for (size_t j = 0; j < 28; ++j) out.push_back(static_cast<uint8_t>(j & 0xff));
        return out;
    }
    if (name == "fuzz_wrap") {
        for (size_t i = 0; i < 2; ++i) {
            out.push_back(static_cast<uint8_t>((i % 3) + 1));
            out.push_back(1);
            out.push_back(0);
            out.push_back(28);
            for (size_t j = 0; j < 28; ++j) {
                out.push_back(static_cast<uint8_t>((i * 31 + j * 17 + 7) & 0xff));
            }
        }
        out.insert(out.end(), {2, 1, 0xff, 0xff});
        for (size_t j = 0; j < 28; ++j) out.push_back(static_cast<uint8_t>(j & 0xff));
        return out;
    }
    if (name == "fuzz_tag") {
        for (size_t i = 0; i < 3; ++i) {
            out.push_back(static_cast<uint8_t>((i % 3) + 1));
            out.push_back(1);
            out.push_back(0);
            out.push_back(28);
            for (size_t j = 0; j < 28; ++j) {
                out.push_back(static_cast<uint8_t>((i * 31 + j * 17 + 7) & 0xff));
            }
        }
        out.insert(out.end(), {4, 0, 0, 16});
        for (size_t j = 0; j < 28; ++j) out.push_back(static_cast<uint8_t>(j & 0xff));
        return out;
    }
    return std::nullopt;
}

const char* err_name(uint8_t code) noexcept {
    switch (code) {
        case 0: return "ok";
        case 1: return "truncated_header";
        case 2: return "bad_tag";
        case 3: return "frame_too_large";
        case 4: return "truncated_payload";
        default: return "unknown";
    }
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
        if (amp == std::string_view::npos) break;
        pos = amp + 1;
    }
    return std::nullopt;
}

std::optional<uint32_t> parse_reps(std::string_view query) noexcept {
    const auto val = query_field(query, "n");
    const std::string_view s = val.value_or("1");
    if (s.empty()) return std::nullopt;
    uint32_t n = 0;
    for (char c : s) {
        if (c < '0' || c > '9') return std::nullopt;
        n = n * 10u + static_cast<uint32_t>(c - '0');
        if (n > 10000u) return std::nullopt;
    }
    return n == 0 ? std::nullopt : std::optional<uint32_t>{n};
}

void write_all(int fd, std::string_view data) noexcept {
    size_t sent = 0;
    while (sent < data.size()) {
        const ssize_t n = ::send(fd, data.data() + sent, data.size() - sent, MSG_NOSIGNAL);
        if (n <= 0) return;
        sent += static_cast<size_t>(n);
    }
}

void respond(int fd, std::string_view status, std::string_view body) {
    std::string resp;
    resp.reserve(160 + body.size());
    resp.append("HTTP/1.1 ");
    resp.append(status);
    resp.append("\r\nContent-Type: application/json\r\nContent-Length: ");
    resp.append(std::to_string(body.size()));
    resp.append("\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n");
    resp.append(body);
    write_all(fd, resp);
}

std::optional<std::string> handle_parse(std::string_view query) {
    const auto preset = query_field(query, "p");
    if (!preset) return std::nullopt;
    auto buf = build_preset(*preset);
    if (!buf) return std::nullopt;
    const auto n_opt = parse_reps(query);
    if (!n_opt) return std::nullopt;
    const uint32_t n = *n_opt;

    const auto start = std::chrono::steady_clock::now();
    tlv::ParseSummary last{false, 0, 0, 0, 0, 0};
    std::span<const uint8_t> sp(*buf);
    for (uint32_t i = 0; i < n; ++i) {
        do_not_optimize(sp);
        last = tlv::parse_stream(sp);
        do_not_optimize(last);
    }
    const auto micros = std::chrono::duration_cast<std::chrono::microseconds>(
                            std::chrono::steady_clock::now() - start)
                            .count();

    std::string out;
    out.reserve(220);
    out.append(R"({"engine":"cpp","preset":")");
    out.append(*preset);
    out.append(R"(","status":")");
    out.append(last.ok ? "ok" : "err");
    out.append(R"(","err_code":")");
    out.append(err_name(last.err_code));
    out.append(R"(","bytes":)");
    out.append(std::to_string(buf->size()));
    out.append(R"(,"frames":)");
    out.append(std::to_string(last.frames));
    out.append(R"(,"payload_bytes":)");
    out.append(std::to_string(last.payload_bytes));
    out.append(R"(,"checksum":)");
    out.append(std::to_string(last.checksum));
    out.append(R"(,"offset":)");
    out.append(std::to_string(last.offset));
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
        respond(fd, "405 Method Not Allowed", R"({"error":"get_only"})");
        ::close(fd);
        return;
    }
    const size_t sp = head.find(' ', 4);
    if (sp == std::string_view::npos) {
        respond(fd, "400 Bad Request", R"({"error":"bad_request"})");
        ::close(fd);
        return;
    }
    const std::string_view target = head.substr(4, sp - 4);
    const size_t qm = target.find('?');
    const std::string_view path = qm == std::string_view::npos ? target : target.substr(0, qm);
    const std::string_view query = qm == std::string_view::npos ? std::string_view{} : target.substr(qm + 1);

    if (path == "/info") {
        respond(fd, "200 OK", R"({"engine":"cpp","bench":"tlv"})");
    } else if (path == "/parse") {
        if (auto body = handle_parse(query)) {
            respond(fd, "200 OK", *body);
        } else {
            respond(fd, "400 Bad Request", R"({"error":"bad_query"})");
        }
    } else {
        respond(fd, "404 Not Found", R"({"error":"not_found"})");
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
    if (listen_fd < 0) return 1;
    int one = 1;
    ::setsockopt(listen_fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(kPort);
    ::inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);

    if (::bind(listen_fd, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0) return 1;
    if (::listen(listen_fd, 128) < 0) return 1;

    std::vector<std::thread> workers;
    workers.reserve(kWorkers - 1);
    for (int i = 1; i < kWorkers; ++i) workers.emplace_back(accept_loop, listen_fd);
    accept_loop(listen_fd);
    return 0;
}
