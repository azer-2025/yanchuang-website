# ASCII Sharks source attribution

Adapted from https://github.com/stackedlol/ascii-sharks
Commit: `fff1af0a4d1ba6315d02982bd904b83ca016a14e`

Copyright (c) 2026 drewdi. Distributed under the MIT license in `LICENSE`.

The engine, fish simulation, species and ASCII renderer are vendored without
additional runtime dependencies. Local adaptations use a white, unruled light
theme, limit background rendering to 30 FPS, and pause when the document is
hidden. The React integration owns cleanup, responsive population and layering.
