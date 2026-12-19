# How the experiment works

## A shared board and independent timers

```mermaid
sequenceDiagram
    participant UI as Browser
    participant RS as Rust on 8081
    participant RT as Rattle on 8080
    UI->>UI: Freeze clues and options, count down 3–2–1
    UI->>UI: Record common start
    par Rust
      UI->>RS: Same board and batch size
      RS->>RS: Time solve loop
      RS-->>UI: Total microseconds and final result
      UI->>UI: Timestamp Rust body
    and Rattle
      UI->>RT: Same board and batch size
      RT->>RT: Time solve loop
      RT-->>UI: Total microseconds and final result
      UI->>UI: Timestamp Rattle body
    end
    UI->>UI: Decode, validate and score both results
```

The [page](rattle/examples/sudoku/ui/page.rs) alternates which request goes first within one event-loop turn. Each binary times its own loop. The browser records wall time through each response. Race compares rounded wall times, Benchmark compares server averages, and the [serial runner](rattle/examples/sudoku/tools/bench.mjs) waits for one batch before requesting the next.

## One search, two build paths

```mermaid
flowchart LR
    P[Shared static page] --> R[Rust sources]
    P --> T[Rattle sources]
    R --> C[Cargo and rustc] --> A[Rust server]
    T --> B[Bazel and Rattle] --> D[Rattle server]
    S[AnTT specification and proofs] --> B
```

[Matched source paths](rattle/examples/sudoku/README.md#compare-the-code) make the implementation inspectable. Each search loads givens into bit masks, scans blanks in row order and keeps the first minimum. A singleton ends the scan. It tries the lowest available digit first and undoes failed placements.

## Why the bug matters

```mermaid
flowchart TD
    A[Validate givens and search] -->|Candidate| B{Final check enabled?}
    A -->|Search failed| N[Refusal]
    B -->|Yes| C{Range, clues and all 27 units valid?}
    B -->|No| U[Unchecked candidate]
    C -->|Yes| S[Checked grid]
    C -->|No| N
    U --> V[Browser conflict display]
    S --> V
```

Bug hunt instructs the search to skip boxes. The checker rebuilds its own tables from scratch. A refusal reports that the solver returned no checked grid. The [Rattle contract](rattle/examples/sudoku/rattle/solver/src/lib.rt) relates every `Some(grid)` from `solve` to [Solves](rattle/examples/sudoku/rattle/solver/specs/Lib.antt). See the [loop invariants](rattle/examples/sudoku/rattle/solver/proofs/Invariants.antt) and [upstream trust model](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md).
