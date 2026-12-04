# ADR-0010: The Node mock is the behavioural reference for §4

- **Status:** Accepted (`T-CORE-2.md` "Read first": "the mock is the behavioural reference for §4").
- **Context:** Web was built before Core had HTTP. A reference was needed.
- **Consequences:** the mock diverges from QNX in at least seven behaviours (INTERFACES §4):
  - navigation disclosures;
  - one ledger row per disclosure;
  - a single crash event;
  - a boolean `mode_restored`;
  - `verified` semantics;
  - lenient JSON;
  - a fabricated week.

  Designers and reviewers then judge the product by behaviour QNX will never show. The X-ray navigation line is dark on QNX.
- **Deputy: DISSENT.**
  - The **contract** (schema + rulings) is the reference.
  - **QNX recordings** (golden fixtures) are the behavioural reference.
  - The mock must replay those fixtures, and must be adjusted to the lease and receipt behaviour QNX actually has.
  - The Design department must bind to the schema, and every design state must be reproducible from a QNX recording.
  - Evidence: G0-03 (the video must come from QNX) is the same principle applied to the video.
