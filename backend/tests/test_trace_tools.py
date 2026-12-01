"""Tools a model calls instead of writing a run (backend/trace_tools), the
skill cards for runs no tool covers (backend/trace_skills), and the choosing
call that connects them to the drawing (live_glyph._choose)."""

import asyncio
import time

import pytest

from backend import live_glyph, live_trace, trace_skills, trace_tools


def _plays(raw: dict) -> dict:
    spec, problems = live_trace.check_trace_spec(raw)
    assert spec is not None, problems
    assert not any("on top of each other" in p or "do not exist" in p for p in problems), problems
    return spec


@pytest.mark.parametrize("tool", trace_tools.TOOLS, ids=lambda t: t.name)
def test_every_tool_runs_its_own_example(tool):
    _plays(trace_tools.call(tool.name, tool.example[1]))


@pytest.mark.parametrize("name,args,run", [
    ("sort", {"algorithm": "Bubble Sort", "values": "5, 1, 4, 2"}, "bubble_sort"),
    ("sort", {"algorithm": "heap", "values": [4, 10, 3, 5, 1]}, "heap_sort"),
    ("search", {"algorithm": "binary search", "values": ["2", "5", "8", "12"], "target": "8"}, "binary_search"),
    ("tree", {"operation": "level order traversal", "values": [50, 30, 70]}, "level"),
    ("tree", {"operation": "build max heap", "values": [4, 10, 3, 5, 1]}, "build_max_heap"),
    ("graph", {"algorithm": "breadth-first search", "edges": [["A", "B"], ["A", "C"], ["B", "D"]], "start": "A"}, "bfs"),
    ("written", {"operation": "addition", "a": 1011, "b": 110, "base": 2}, "binary_addition"),
    ("written", {"operation": "long division", "a": 847, "b": 7}, "long_division"),
    ("number", {"operation": "GCD", "numbers": [48, 18]}, "hcf_by_division"),
    ("fraction", {"operation": "divide", "a": "3 / 4", "b": "1/2"}, "fraction_division"),
    ("equation", {"equation": "x^2 - 5x + 6 = 0"}, "quadratic_equation"),
    ("balance", {"equation": "hydrogen + oxygen -> water"}, "balance_equation"),
    ("linked_list", {"operation": "remove", "values": [10, 20, 30], "position": 1}, "linked_list_delete"),
])
def test_arguments_are_read_the_way_a_small_model_writes_them(name, args, run):
    raw = trace_tools.call(name, args)
    _plays(raw)
    assert raw["name"].startswith(run), raw["name"]


@pytest.mark.parametrize("name,args,said", [
    ("paint", {}, "no tool called"),
    ("sort", {"algorithm": "bogo", "values": [3, 1, 2]}, "must be one of"),
    ("sort", {"algorithm": "merge"}, "missing"),
    ("sort", {"algorithm": "merge", "values": list(range(12))}, "at most 6"),
    ("search", {"algorithm": "linear", "values": [3, 1, 2]}, '"target"'),
    ("fraction", {"operation": "add", "a": "three quarters", "b": "1/2"}, "like \"3/4\""),
    ("balance", {"equation": "H2 + O2 -> H2O2 + N2"}, "N appears only on the right"),
    ("linked_list", {"operation": "insert", "values": [1, 2, 3]}, '"value"'),
    ("sort", "bubble 5 3 1", '"args" must be an object'),
])
def test_a_wrong_call_says_what_to_fix(name, args, said):
    with pytest.raises(trace_tools.ToolError, match=said):
        trace_tools.call(name, args)


def test_reading_the_choice():
    assert trace_tools.read_choice({"tool": "Sort", "args": {"algorithm": "quick"}}).tool == "sort"
    assert trace_tools.read_choice({"draw": "figure"}).draw == "figure"
    pick = trace_tools.read_choice({"draw": "trace", "skill": "Weighted Graph"})
    assert (pick.draw, pick.skill) == ("trace", "weighted_graph")
    assert trace_tools.read_choice({"draw": "trace", "skill": "nonsense"}).skill is None
    for junk in (None, [], "sort", {"tool": "none"}, {"items": []}):
        assert trace_tools.read_choice(junk) == trace_tools.Choice()


def test_the_choosing_prompt_lists_every_tool_and_card():
    prompt = trace_tools.choose_prompt(None, "bubble sort on 5 1 4")
    for tool in trace_tools.TOOLS:
        assert tool.name in prompt
    for skill in trace_skills.skills():
        assert skill.name in prompt
    assert "YOUR LAST ANSWER" in trace_tools.choose_prompt(None, "x", retry="sort -> too many")


def test_skill_cards_load_and_are_found():
    names = {s.name for s in trace_skills.skills()}
    assert {"table", "call_tree", "weighted_graph", "working", "array", "particles", "machine"} <= names
    assert trace_skills.find("call tree").name == "call_tree"
    assert trace_skills.guess("edit distance between two words").name == "table"
    assert trace_skills.guess("Bellman-Ford algorithm").name == "weighted_graph"
    assert trace_skills.guess("the human heart") is None
    assert all(len(s.card) < 2600 for s in trace_skills.skills())


# ── The choosing call inside draw_live ────────────────────────────────────

def _fake_model(answers: list, prompts: list):
    async def ask(prompt, deadline, *, quick=False):
        prompts.append((quick, prompt))
        return answers.pop(0)
    return ask


@pytest.fixture
def tools_on(monkeypatch):
    monkeypatch.setattr(live_glyph, "LIVE_GLYPH_TOOLS", True)
    monkeypatch.setattr(live_glyph, "LIVE_GLYPH_REVIEW", False)


def test_a_tool_answer_is_the_whole_drawing(monkeypatch, tools_on):
    prompts: list = []
    monkeypatch.setattr(live_glyph, "_ask", _fake_model(
        [{"tool": "balance", "args": {"equation": "Na + H2O -> NaOH + H2"}}], prompts))
    spec = asyncio.run(live_glyph.draw_live(None, "what happens when sodium is dropped in water", [],
                                            deadline=time.monotonic() + 60))
    assert spec["name"] == "live_balance_equation" and spec["_rank"] == 2.0
    assert len(prompts) == 1 and prompts[0][0] is True


def test_a_refused_call_gets_one_more_try_with_the_reason(monkeypatch, tools_on):
    prompts: list = []
    monkeypatch.setattr(live_glyph, "_ask", _fake_model([
        {"tool": "sort", "args": {"algorithm": "merge", "values": list(range(9))}},
        {"tool": "sort", "args": {"algorithm": "merge", "values": [8, 3, 5, 1]}},
    ], prompts))
    spec = asyncio.run(live_glyph.draw_live(None, "merge these nine numbers", [], deadline=time.monotonic() + 60))
    assert spec["name"] == "live_merge_sort"
    assert "at most 6" in prompts[1][1]


def test_no_tool_picks_the_format_and_the_card(monkeypatch, tools_on):
    run = {"name": "knapsack", "items": [{"id": "a", "text": "1", "at": [0, 0]}, {"id": "b", "text": "2", "at": [1, 0]}],
           "steps": [{"say": f"Step {n}.", "mark": {"a": "compare"}} for n in range(6)] + [
               {"say": "Done.", "mark": {"b": "done"}}]}
    prompts: list = []
    monkeypatch.setattr(live_glyph, "_ask", _fake_model([{"draw": "trace", "skill": "table"}, run], prompts))
    spec = asyncio.run(live_glyph.draw_live(None, "edit distance from kitten to sitting", [],
                                            deadline=time.monotonic() + 60))
    assert spec["kind"] == "trace"
    drawing = prompts[1][1]
    assert prompts[1][0] is False and "DRY-RUN" in drawing and "A TABLE FILLED ONE CELL AT A TIME" in drawing


def test_a_figure_answer_sends_the_figure_prompt(monkeypatch, tools_on):
    prompts: list = []
    monkeypatch.setattr(live_glyph, "_ask", _fake_model([{"draw": "figure"}, {"name": "x"}, {"name": "x"}], prompts))
    asyncio.run(live_glyph.draw_live(None, "the human heart", [], deadline=time.monotonic() + 60))
    assert len(prompts) >= 2 and "DRY-RUN" not in prompts[1][1]


def test_a_quick_call_does_not_wait_out_an_overloaded_gemini(monkeypatch):
    seen = {}

    async def gemini(prompt, deadline, images=None, *, quick=False):
        seen["budget"] = deadline - time.monotonic()
        raise RuntimeError("no Gemini answer in time: ClientError('503 UNAVAILABLE. high demand')")

    async def groq(prompt, deadline=None, *, quick=False):
        seen["groq_quick"] = quick
        return {"tool": "sort", "args": {"algorithm": "bubble", "values": [3, 1, 2]}}

    monkeypatch.setattr(live_glyph, "GEMINI_API_KEYS", ["k"])
    monkeypatch.setattr(live_glyph, "_gemini_out_until", 0.0)
    monkeypatch.setattr(live_glyph, "_ask_gemini", gemini)
    monkeypatch.setattr(live_glyph, "_ask_groq", groq)
    answer = asyncio.run(live_glyph._ask("choose", time.monotonic() + 120, quick=True))
    assert answer["tool"] == "sort" and seen["groq_quick"] is True
    assert seen["budget"] <= live_glyph._QUICK_GEMINI + 0.5
    assert not live_glyph._gemini_usable()            # benched for a while: the drawing goes straight to Groq


def test_a_failed_choosing_call_falls_back_to_the_words(monkeypatch, tools_on):
    prompts: list = []

    async def ask(prompt, deadline, *, quick=False):
        prompts.append((quick, prompt))
        if quick:
            raise RuntimeError("quota")
        return {"switch": "figure"}

    monkeypatch.setattr(live_glyph, "_ask", ask)
    asyncio.run(live_glyph.draw_live(None, "radix sort", [], deadline=time.monotonic() + 60))
    assert prompts[0][0] is True and "DRY-RUN" in prompts[1][1]
