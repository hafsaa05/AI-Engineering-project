"""Test-session setup that has to run before backend modules are imported."""

import os

# Keep the suite out of the app's log file. Importing backend.main attaches the
# LOG_FILE handler, so without this a test run interleaves warnings from fake
# providers ("[CLAUDE] timed out after 240s") with the real ones an incident gets
# read from. Set here rather than in pyproject.toml, which would need pytest-env.
os.environ["LOG_FILE"] = ""
# The choosing call before a drawing (backend/trace_tools) is a real model call;
# the tests that exercise it switch it on themselves with a fake model.
os.environ["LIVE_GLYPH_TOOLS"] = "false"
