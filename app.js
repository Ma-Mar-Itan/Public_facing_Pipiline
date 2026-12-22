// Shows status.json. Uses textContent only, never innerHTML, so nothing in the file can run as code.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var data = null, tab = "tracker", open = {};
  var pick = { stage: "", round: "", phase: "", step: "", going: "" };

  // status -> what a student reads, badge colour, one plain sentence. Order is the order of the buttons.
  var STAGES = {
    preparing: ["Getting ready to send", "", "We are preparing it for a journal."],
    technical_check: ["Just submitted", "blue", "The journal is checking the files before an editor reads it."],
    with_editor: ["With editor", "blue", "The editor is deciding what happens next."],
    under_review: ["Under review", "blue", "Experts are reading it. This is often the longest wait."],
    revise: ["Being revised", "amber", "The reviewers asked for changes and we are making them."],
    rejected: ["Rejected", "red", "The journal said no. We are choosing where to send it next."],
    accepted: ["Accepted", "green", "The journal has agreed to publish it."],
    published: ["Published", "green", "It is out."],
    withdrawn: ["Withdrawn", "", "We took it back from the journal."],
    retired: ["Retired", "", "We have stopped working on this paper."]
  };
  var TRACK = ["Checks", "Editor", "Reviewers", "Decision"];
  var PHASES = {
    Define: "Question, reading, design", Prepare: "Collecting and checking data", Test: "Running the tests",
    Review: "Checking and writing", Released: "Finished"
  };
  var GOING = {
    "in progress": ["In progress", "blue"], "waiting for supervisor review": ["Waiting for supervisor", "amber"],
    "on hold": ["On hold", "red"], "approved, starting soon": ["Starting soon", ""], "complete": ["Finished", "green"]
  };
  var SAYS = ["Turning the idea into a clear question.", "Reading what other papers have already found.",
    "Deciding how the question will be tested.", "Gathering the data the study needs.",
    "Making sure the data is complete and correct.", "Looking at how the data behaves before testing.",
    "Repeating a published result to check our setup.", "Running the main tests.",
    "Testing whether the result still holds when we change the setup.", "Checking the work before it is written up.",
    "Writing the paper.", "Finished and ready to send to a journal."];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    for (var i = 3; i < arguments.length; i++) if (arguments[i]) n.appendChild(arguments[i]);
    return n;
  }
  function day(s) { return new Date(s + "T12:00:00"); }
  function nice(s, how) {
    var o = how || { day: "numeric", month: "long" };
    if (!how && day(s).getFullYear() !== new Date().getFullYear()) o.year = "numeric";
    return day(s).toLocaleDateString("en-GB", o);
  }
  function daysTo(s) { var now = new Date(); now.setHours(12, 0, 0, 0); return Math.round((day(s) - now) / 864e5); }
  function count(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function roundName(r) { return r ? "R" + r : "First submission"; }
  function stage(p) { return STAGES[p.status] || [(data.statuses || {})[p.status] || p.status, "", ""]; }
  function going(p) { return GOING[p.status] || [p.status, ""]; }

  function paper(p) {
    var s = stage(p), card = el("article", "card", null, el("h2", "", p.title));
    if (p.journal) card.appendChild(el("p", "journal", p.journal));
    card.appendChild(el("div", "state", null, el("span", "badge " + s[1], s[0] + (p.round ? " · R" + p.round : "")),
      p.since ? el("span", "", "Since " + nice(p.since)) : null));
    if (s[2]) card.appendChild(el("p", "", s[2]));
    if (["technical_check", "with_editor", "under_review", "revise"].indexOf(p.status) >= 0) {
      var track = el("ol", "track");
      TRACK.forEach(function (name, i) {
        var li = el("li", i + 1 < p.step ? "past" : i + 1 > p.step ? "" : p.status === "revise" ? "amber" : "now", name);
        if (i + 1 === p.step) li.setAttribute("aria-current", "step");
        track.appendChild(li);
      });
      card.appendChild(track);
    }
    if (p.past.length) {
      var ul = el("ul");
      p.past.forEach(function (h) {
        ul.appendChild(el("li", "", null, el("span", "", h.journal),
          el("span", "", h.outcome + (h.decided ? ", " + nice(h.decided, { month: "long", year: "numeric" }) : ""))));
      });
      card.appendChild(el("div", "before", null, el("h3", "", "Tried before"), ul));
    }
    var ago = p.last_checked ? -daysTo(p.last_checked) : null;
    var foot = el("div", "foot", null,
      el("span", "", ago === null ? (p.step && p.step < 4 ? "Not checked yet" : "") :
        "Last checked " + nice(p.last_checked) + " (" + (ago <= 0 ? "today" : count(ago, "day") + " ago") + ")"),
      p.code ? el("span", "", p.code) : null);
    if (foot.textContent) card.appendChild(foot);
    return card;
  }

  function expected(name, when) {
    if (!when) return null;
    var left = daysTo(when);
    var n = el("span", "", null, el("b", "", name + ": "), document.createTextNode(nice(when) + " "));
    n.appendChild(el("span", left < 0 ? "late" : "",
      "(" + (left === 0 ? "today" : left > 0 ? "in " + count(left, "day") : count(-left, "day") + " late") + ")"));
    return n;
  }

  function project(p, key) {
    var g = going(p), card = el("article", "card", null, el("h2", "", p.title));
    card.appendChild(el("div", "state", null, p.priority !== null && p.priority !== undefined ?
      el("span", "badge dark", "Priority " + p.priority) : null, el("span", "badge " + g[1], g[0]), el("span", "", p.phase)));
    if (p.stage) card.appendChild(el("p", "", null, el("strong", "", p.stage_name), el("br"), el("span", "soft", SAYS[p.stage - 1])));
    else card.appendChild(el("p", "soft", PHASES[p.phase] || ""));
    if (p.next_update || p.deadline)
      card.appendChild(el("p", "dates", null, expected("Next update", p.next_update), expected("Deadline", p.deadline)));
    if (!p.stage) {
      if (p.code) card.appendChild(el("div", "foot", null, el("span", "", p.code)));
      return card;
    }
    var bar = el("div", "steps-bar"), list = el("ol", "steps");
    bar.setAttribute("aria-hidden", "true");
    for (var i = 1; i <= p.stages; i++) {
      var c = i < p.stage || p.status === "complete" ? "past" : i === p.stage ? "now" : "";
      bar.appendChild(el("span", c));
      list.appendChild(el("li", c, data.stage_names[i] + (c === "past" ? " (done)" : c === "now" ? " (now)" : "")));
    }
    var more = el("button", "plain", open[key] ? "Hide steps" : "See all steps");
    more.type = "button";
    more.dataset.key = "steps-" + key;
    more.setAttribute("aria-expanded", String(!!open[key]));
    more.addEventListener("click", function () { open[key] = !open[key]; render(); });
    card.appendChild(bar);
    card.appendChild(el("div", "foot", null, el("span", "", "Step " + p.stage + " of " + p.stages + (p.code ? " · " + p.code : "")), more));
    if (open[key]) card.appendChild(list);
    return card;
  }

  function button(cls, group, value, inside) {
    var on = pick[group] === value, b = el("button", cls);
    b.type = "button";
    b.dataset.key = group + "-" + value;
    b.setAttribute("aria-pressed", String(on));
    inside.forEach(function (n) { b.appendChild(n); });
    b.addEventListener("click", function () {
      pick[group] = on ? "" : value;
      if (group === "phase") pick.step = "";
      render();
    });
    return b;
  }
  // choices: [value, name]; rows: what the other filters leave; test(row, value) says whether a choice keeps the row
  function chips(title, group, choices, rows, test) {
    var box = el("div", "chips");
    box.dataset.row = group;
    choices.forEach(function (c) {
      var n = rows.filter(function (r) { return c[0] === "" || test(r, c[0]); }).length;
      box.appendChild(button("chip", group, c[0], [document.createTextNode(c[1]), el("span", "", n)]));
    });
    return el("section", "", null, el("h2", "ask", title), box);
  }

  var is = {
    stage: function (r, v) { return r.status === v; }, round: function (r, v) { return r.round === v; },
    phase: function (r, v) { return r.phase === v; }, step: function (r, v) { return r.stage === v; },
    going: function (r, v) { return r.status === v; }
  };
  function keep(rows, groups) {
    return rows.filter(function (r) {
      return groups.every(function (g) { return pick[g] === "" || is[g](r, pick[g]); });
    });
  }

  function render() {
    var focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    var tracker = tab === "tracker", all = tracker ? data.papers : data.projects, q = $("find").value.trim().toLowerCase();
    var rows = all.filter(function (r) {
      return [r.title, r.code, r.journal || ""].join(" ").toLowerCase().indexOf(q) >= 0;
    });
    $("tab-tracker").setAttribute("aria-pressed", String(tracker));
    $("tab-pipeline").setAttribute("aria-pressed", String(!tracker));
    $("heading").textContent = tracker ? "Where our papers are" : "What we are working on";
    $("lede").textContent = tracker ? "Finished papers, and how far each one is with its journal."
      : "Papers still being researched, before they go to a journal. The highest priority comes first.";
    $("find").placeholder = tracker ? "Title, code or journal" : "Title or project code";
    var filters = $("filters"), list = $("papers"), shown;
    var swiped = {};  // on a phone the filter rows are swiped sideways: keep their place when they are drawn again
    filters.querySelectorAll("[data-row]").forEach(function (n) { swiped[n.dataset.row] = n.scrollLeft; });
    filters.textContent = list.textContent = "";

    if (tracker) {
      var used = Object.keys(STAGES).filter(function (k) { return all.some(function (r) { return r.status === k; }); });
      var top = Math.max.apply(null, [0].concat(all.map(function (r) { return r.round; })));
      var rounds = [["", "Any round"]];
      for (var r = 0; r <= top; r++) rounds.push([r, roundName(r)]);
      if (all.length) {
        filters.appendChild(chips("Where is it?", "stage", [["", "All"]].concat(used.map(function (k) { return [k, STAGES[k][0]]; })),
          keep(rows, ["round"]), is.stage));
        if (top) filters.appendChild(chips("Which round?", "round", rounds, keep(rows, ["stage"]), is.round));
      }
      shown = keep(rows, ["stage", "round"]);
      shown.forEach(function (p) { list.appendChild(paper(p)); });
    } else {
      var inPhase = keep(rows, ["going"]), pipe = el("div", "pipe"), first = 1, steps = [];
      data.phases.forEach(function (ph) {
        var n = inPhase.filter(function (r) { return r.phase === ph.name; }).length;
        pipe.appendChild(button("phase", "phase", ph.name, [el("span", "num", n),
          el("span", "", ph.name, el("small", "", PHASES[ph.name] || ""))]));
        if (pick.phase === ph.name) for (var i = first; i <= ph.last; i++) steps.push([i, data.stage_names[i]]);
        first = ph.last + 1;
      });
      filters.appendChild(el("section", "card phases", null, el("h2", "ask", "Papers in each phase"), pipe));
      var stepped = keep(rows, ["going", "phase"]);
      if (steps.length > 1 && stepped.some(function (r) { return r.stage; }))
        filters.appendChild(chips("Steps in this phase", "step", [["", "All steps"]].concat(steps), stepped, is.step));
      var states = Object.keys(GOING).filter(function (k) { return all.some(function (r) { return r.status === k; }); });
      if (states.length > 1)
        filters.appendChild(chips("How is it going?", "going", [["", "All"]].concat(states.map(function (k) { return [k, GOING[k][0]]; })),
          keep(rows, ["phase", "step"]), is.going));
      shown = keep(rows, ["phase", "step", "going"]);
      shown.forEach(function (p) { list.appendChild(project(p, all.indexOf(p))); });
    }
    $("shown").textContent = !all.length ? "No papers here yet." : shown.length === all.length ? "All " + count(all.length, "paper")
      : shown.length ? "Showing " + shown.length + " of " + count(all.length, "paper") : "No papers match.";
    $("clear").hidden = shown.length === all.length;
    filters.querySelectorAll("[data-row]").forEach(function (n) { n.scrollLeft = swiped[n.dataset.row] || 0; });
    if (focused) {
      var again = document.querySelector('[data-key="' + CSS.escape(focused) + '"]');
      if (again) again.focus({ preventScroll: true });
    }
  }

  function go(name) { tab = name; render(); window.scrollTo(0, 0); }
  $("tab-tracker").addEventListener("click", function () { go("tracker"); });
  $("tab-pipeline").addEventListener("click", function () { go("pipeline"); });
  $("clear").addEventListener("click", function () {
    Object.keys(pick).forEach(function (k) { pick[k] = ""; });
    $("find").value = "";
    render();
    $("find").focus();
  });

  fetch("status.json", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      data = d;
      document.title = $("site-title").textContent = d.title || "Our research";
      $("updated").textContent = "Last updated " + new Date(d.generated).toLocaleString("en-GB",
        { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) + ".";
      var code = new URLSearchParams(location.search).get("code");
      if (code) {
        $("find").value = code;
        var here = function (r) { return r.code && r.code.toLowerCase() === code.toLowerCase(); };
        if (!d.papers.some(here) && d.projects.some(here)) tab = "pipeline";
      }
      $("find").addEventListener("input", render);
      render();
    })
    .catch(function () { $("shown").textContent = "The papers could not be loaded. Try again later."; });
})();
