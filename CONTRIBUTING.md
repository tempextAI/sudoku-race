# Contributing

Open a project issue for a reproducible discrepancy or proposal. Include the revision, platform, commands, puzzle, mode, checker settings and expected and observed results. Use the [private reporting path](SECURITY.md) for sensitive information.

1. Branch from `main`. Keep corresponding executable changes in both language trees. Explain every file or language-specific difference. Preserve the shared page symlinks.
2. Run the [source and CSV checks](README.md#inspect-the-evidence-with-node-22). Stage changes before assembling a fresh workspace. The preparation script copies tracked index contents.
3. Run the [build, proof, API and Worker checks](rattle/examples/sudoku/README.md#run-locally). Attach the relevant commands and results. Include a failing case for a fix and a proof review for contract changes.
4. For performance claims, attach the raw serial CSV, warm-ups, build flags, hardware, translation layer and executable hashes. Give each run its own identity.
5. Open a pull request. Identify any changes to assumptions, source parity, proof scope, measured work or redistribution rights. Credit each new source and include its terms.

Keep discussion focused on reproducible technical claims. Reviewers should be able to repeat every reported result from the submitted materials.

## Releases

Every release requires a dated `## [vX.Y.Z] - YYYY-MM-DD` section in `CHANGELOG.md`. Verify it with `./tools/check-changelog.sh vX.Y.Z` before tagging. Include that changelog section in the GitHub Release notes and bundle `CHANGELOG.md` inside every release archive.
