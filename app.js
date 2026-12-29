// Insert all data as text, including titles and journal names.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var data = null, tab = "tracker";
  // The project that is open, as {tab, title}; the page it was opened from; and how far down that page was.
  var at = null, from = null, down = 0;
  var who = kept("tasks-for") || "", shut = kept("closed") || {}, finished = {};
  var pick = { stage: "", round: "", checked: "", phase: "", step: "", going: "" };

  // status -> what a student reads, badge colour, one plain sentence. Order is the order of the buttons.
  var STAGES = {
    preparing: ["Not submitted", "", "We are preparing it for a journal."],
    technical_check: ["Technical check", "blue", "The journal is checking the files before an editor reads it."],
    with_editor: ["With editor", "blue", "The editor is deciding what happens next."],
    under_review: ["Under review", "blue", "Reviewers are checking the paper and preparing their comments."],
    decision: ["Decision in Process", "blue", "The reviews are in and the editor is making a decision."],
    revise: ["Revising", "amber", "The reviewers asked for changes and we are making them."],
    rejected: ["Rejected", "red", "We’re choosing a new journal."],
    accepted: ["Accepted", "green", "The journal has agreed to publish it."],
    published: ["Published", "green", "The paper is now available to read."],
    withdrawn: ["Withdrawn", "", "We took it back from the journal."],
    retired: ["Retired", "", "We have stopped working on this paper."]
  };
  var WITH = [["With a journal", ["technical_check", "with_editor", "under_review", "decision", "revise"]], ["Choosing a journal", ["rejected", "preparing"]],
    ["Accepted and published", ["accepted", "published"]], ["No longer sent", ["withdrawn", "retired"]]];
  var TRACK = ["Checks", "Editor", "Reviewers", "Decision"];
  var PHASES = {
    "On hold": "Resting for a while", "Conceptualization": "Shaping the question",
    "Literature review": "Reading other papers", "Methodology": "Planning the tests",
    "Data collection": "Gathering and checking", "Analysis": "Running the tests",
    "Writing": "Drafting the text", "Review": "Checking the draft", "Ready": "Ready to submit", "Submitted": "With a journal"
  };
  var GOING = {
    "in progress": ["In progress", "blue"], "waiting for supervisor review": ["Waiting for supervisor", "amber"],
    "needs attention": ["Needs attention", "red"], "on hold": ["On hold", ""], "approved, starting soon": ["Starting soon", ""], "complete": ["Ready", "green"]
  };
  var SAYS = ["Turning the idea into a clear question.", "Reading what other papers have already found.",
    "Deciding how the question will be tested.", "Gathering the data the study needs.",
    "Making sure the data is complete and correct.", "Looking at how the data behaves before testing.",
    "Repeating a published result to check our setup.", "Running the main tests.",
    "Testing whether the result still holds when we change the setup.", "Checking the work before it is written up.",
    "Writing the paper.", "Finished and ready to send to a journal."];

  // What this browser remembers for its reader. With storage off, it lasts until the page closes.
  function kept(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
  function keepFor(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* as above */ } }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    for (var i = 3; i < arguments.length; i++) if (arguments[i]) n.appendChild(arguments[i]);
    return n;
  }
  function day(s) { return new Date(s + "T12:00:00"); }
  function nice(s, how) {
    var o = how || { day: "numeric", month: "short" };
    if (!how && day(s).getFullYear() !== new Date().getFullYear()) o.year = "numeric";
    return day(s).toLocaleDateString("en-GB", o);
  }
  function daysTo(s) { var now = new Date(); now.setHours(12, 0, 0, 0); return Math.round((day(s) - now) / 864e5); }
  function count(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function roundName(r) { return r ? "R" + r : "First submission"; }
  function stage(p) { return STAGES[p.status] || [(data.statuses || {})[p.status] || p.status, "", ""]; }
  function going(p) { return GOING[p.status] || [p.status, ""]; }

  function badge(label, colour) {
    return el("span", "badge " + colour, label);
  }

  function press(cls, act) {
    var b = el.apply(null, ["button", cls, null].concat(Array.prototype.slice.call(arguments, 2)));
    b.type = "button";
    b.addEventListener("click", function () { act(b); });
    return b;
  }
  function line(parts) {  // [words, colour] pieces with a dot between them
    var n = el("span", "sub");
    parts.filter(function (x) { return x && x[0]; }).forEach(function (x, i) {
      if (i) n.append(" · ");
      n.appendChild(el("span", x[1] || "", x[0]));
    });
    return n;
  }
  function bar(now, total) {
    var n = el("span", "bar");
    n.setAttribute("aria-hidden", "true");
    for (var i = 1; i <= total; i++) n.appendChild(el("i", i < now ? "past" : i === now ? "now" : ""));
    return n;
  }

  // The steps a project goes through. On hold is a rest, not a step, and Submitted belongs to the tracker.
  function steps() { return data.phases.map(function (p) { return p.name; }).filter(function (n) { return n !== "On hold" && n !== "Submitted"; }); }
  function stepOf(p) { return steps().indexOf(p.phase) + 1; }
  function where(p) { return p.phase + (stepOf(p) ? ", step " + stepOf(p) + " of " + steps().length : ""); }
  function active(p) { return WITH[0][1].includes(p.status); }
  // The same rule as the app's filter: a finished paper has nothing left to check.
  function unchecked(p) { return (active(p) || WITH[1][1].includes(p.status)) && (!p.last_checked || daysTo(p.last_checked) < 0); }
  function said(p) { var s = stage(p); return [s[0] + (p.round ? " · R" + p.round : ""), "tone " + s[1]]; }

  function paper(p) {
    return press("item", function () { visit("tracker", p.title); }, el("b", "", p.title), line([said(p), [p.journal]]),
      active(p) ? bar(p.step, TRACK.length) : null);
  }
  function project(p) {
    var g = going(p), late = p.next_update && daysTo(p.next_update) < 0;
    return press("item", function () { visit("pipeline", p.title); }, el("b", "", p.title),
      line([["red", "amber"].includes(g[1]) ? [g[0], "tone " + g[1]] : null, [where(p)],
        p.next_update ? [(late ? "Update was due " : "Next update ") + nice(p.next_update), late ? "late" : ""] : null]),
      stepOf(p) ? bar(stepOf(p), steps().length) : null);
  }
  function group(rows, name) {
    return el("section", "", null, name ? el("h2", "group", name) : null, el.apply(null, ["div", "card", null].concat(rows)));
  }

  function left(when) {
    var n = daysTo(when);
    return n === 0 ? "today" : n > 0 ? count(n, "day") + " left" : count(-n, "day") + " late";
  }
  function facts(rows) {
    var list = el("dl", "facts");
    rows.forEach(function (f) {
      if (f && f[1]) list.appendChild(el("div", "", null, el("dt", "", f[0]), el("dd", f[2] || "", f[1])));
    });
    return list;
  }
  function when(name, date) { return date && [name, nice(date) + ", " + left(date), daysTo(date) < 0 ? "late" : ""]; }

  // One project's own page: where it is, what is known about it, and its tasks on the step each belongs to.
  function detail(p) {
    var mineNow = listed("task").filter(function (t) { return t.paper === p.title; }).sort(byDue), card = el("div", "card about");
    if (p.note) card.appendChild(el("p", "note", p.note));
    if (at.tab === "tracker") {
      var ago = p.last_checked ? -daysTo(p.last_checked) : null;
      if (active(p)) card.appendChild(progress(p, stage(p)[1]));
      card.append(el("p", "", stage(p)[2]), facts([["Journal", p.journal], ["Status", said(p)[0], said(p)[1]], ["Since", p.since && nice(p.since)],
        (p.last_checked || active(p)) && ["Last checked", ago === null ? "Not checked yet" : ago <= 0 ? "Today" : count(ago, "day") + " ago"],
        ["Code", p.code]]));
      if (p.past.length) card.append(el("h2", "", "Tried before"), facts(p.past.map(function (h) {
        return [h.journal, h.outcome + (h.decided ? ", " + nice(h.decided, { month: "short", year: "numeric" }) : "")];
      })));
      return [card].concat(mineNow.length ? [group(mineNow.map(task), "Tasks")] : []);
    }
    var known = facts([["Status", going(p)[0], "tone " + going(p)[1]], when("Next update", p.next_update), when("Deadline", p.deadline),
      p.priority != null && ["Priority", p.priority], ["Code", p.code]]);
    card.appendChild(known);
    var names = steps(), now = stepOf(p), here = function (t) { return names.includes(t.step); };
    var loose = mineNow.filter(function (t) { return !here(t); }), road = el("ol", "card road"), run = [];
    function flush(done) {  // steps with nothing on them share one line
      if (!run.length) return;
      road.appendChild(el("li", done ? "past" : "next", null,
        el("h3", "", run.length > 1 ? count(run.length, "step") + (done ? " finished" : " to come") : run[0]),
        el("p", "", run.length > 1 ? run.join(", ") : done ? "Finished" : "Still to come")));
      run = [];
    }
    names.forEach(function (name, i) {
      var on = mineNow.filter(function (t) { return t.step === name; }), done = i + 1 < now, current = i + 1 === now;
      if (current) flush(true);
      if (!on.length && !current) return run.push(name);
      flush(done);
      var li = el("li", current ? "now" : done ? "past" : "next", null, el("h3", "", name),
        el("p", "", current ? "The project is here. " + (p.stage ? SAYS[p.stage - 1] : PHASES[name] + ".") : done ? "Finished" : "Still to come"),
        on.length ? el.apply(null, ["div", "box", null].concat(on.map(task))) : null);
      if (current) li.setAttribute("aria-current", "step");
      road.appendChild(li);
    });
    flush(false);
    return [el("section", "", null, el("h2", "group", "Steps"), road)].concat(loose.length ? [group(loose.map(task), "Tasks")] : [],
      el("section", "", null, el("h2", "group", "Details"), card));
  }
  function progress(p, colour) {
    var track = el("ol", "track " + colour);
    TRACK.forEach(function (name, index) {
      var step = index + 1;
      var li = el("li", step < p.step ? "past" : step === p.step ? "now" : "", name);
      if (step < p.step) li.appendChild(el("span", "tick"));
      if (step === p.step) li.setAttribute("aria-current", "step");
      track.appendChild(li);
    });
    return track;
  }

  // What this browser sent. The id is the only proof of who sent it, so it never leaves this list and the form;
  // the page knows each one by a fingerprint of the id.
  var mine = kept("sent") || [];
  function save() { keepFor("sent", mine); }
  function owned(r) { return r.id && mine.find(function (m) { return m.shown === r.id; }); }
  function onPage(m) { return (m.kind === "topic" ? data.topics : data.tasks).find(function (r) { return r.id === m.shown; }); }

  // Once the app has read a change, the page is right again and what is kept here only proves who sent it.
  function settle() {
    data.tasks = data.tasks || [];
    data.topics = data.topics || [];
    mine = mine.filter(function (m) {
      if ((data.collected || "") < m.sent) return true;
      m.settled = true;
      m.gone = false;
      return !!onPage(m);
    });
    save();
  }
  function local(m) {
    var v = m.values, at = data.papers.some(function (p) { return p.title === v.paper; }) ? "tracker" : "pipeline";
    return m.kind === "topic" ? { id: m.shown, topic: v.text, detail: v.detail } :
      { id: m.shown, waiting: m.waiting, task: v.text, students: v.people, due: v.due, done: v.done ? v.done_on : "",
        paper: v.paper, where: v.paper ? at : "" };
  }
  function listed(kind) {
    var rows = kind === "topic" ? data.topics : data.tasks;
    var fresh = mine.filter(function (m) { return m.kind === kind && !m.settled; });
    var added = fresh.filter(function (m) { return !m.gone && !onPage(m); }).map(local);
    return added.concat(rows.map(function (r) {
      var m = fresh.find(function (m) { return m.shown === r.id; });
      return !m ? r : m.gone ? null : local(m);
    }).filter(Boolean));
  }
  function send(message) {
    // Plain text, because Google's scripts cannot answer the check a browser makes before sending JSON.
    return fetch(data.form, { method: "POST", body: JSON.stringify(message), headers: { "Content-Type": "text/plain;charset=utf-8" },
      credentials: "omit", signal: AbortSignal.timeout(40000) })
      .then(function (r) { return r.json(); })
      .then(function (answer) {
        if (!answer.ok) throw new Error(answer.error);
        return answer.sent || new Date().toISOString();
      });
  }
  function why(error) {
    return error.message === "full" ? "Too many messages are waiting right now. Try again in an hour." :
      "It wasn’t sent. Check your connection and try again.";
  }
  function actions(r, kind) {
    var m = data.form && owned(r);
    if (!m) return null;
    var box = el("div", "own"), name = r.task || r.topic, problem = el("p", "problem");
    problem.setAttribute("role", "alert");
    problem.hidden = true;
    function action(label, act) {
      var b = el("button", "plain", label);
      b.type = "button";
      b.dataset.key = label + r.id;
      b.setAttribute("aria-label", label + ": " + name);
      b.addEventListener("click", function () { act(b); });
      box.appendChild(b);
    }
    if (kind === "task") action(r.done ? "Not done" : "Mark as done", function (b) {
      var now = new Date(), values = { text: r.task, people: r.students, paper: r.paper, due: r.due, done: r.done ? "" : "yes",
        done_on: new Date(now - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) };
      b.disabled = true;
      send(Object.assign({ id: m.id, kind: kind }, values)).then(function (sent) {
        Object.assign(m, { sent: sent, values: values, waiting: !!r.waiting, settled: false });
        save();
        $("about").close();
        render();
      }).catch(function (error) { problem.textContent = why(error); problem.hidden = false; b.disabled = false; });
    });
    if (!r.done) action("Edit", function () { $("about").close(); forms[kind](m, r); });
    action("Delete", function () { $("about").close(); forms.gone(m, r); });
    box.appendChild(problem);
    return box;
  }
  function topic(t) {
    var words = el("div", "job", null, el("h2", "", t.topic), t.detail ? el("p", "detail", t.detail) : null, actions(t, "topic"));
    return el("article", "row", null, words, badge("Waiting for approval", "amber"));
  }

  function late(t) { return !t.done && !t.waiting && t.due && daysTo(t.due) < 0; }
  function byDue(a, b) {  // open before done; then the nearest date; then what has no date
    function rank(t) { return (t.done ? "2" : "1") + (t.due || "9999"); }
    return rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0;
  }
  function state(t) {
    if (t.done) return ["Done " + nice(t.done)];
    if (t.waiting) return ["Waiting for approval", "tone amber"];
    if (!t.due) return [""];
    var n = daysTo(t.due);
    return n < 0 ? [count(-n, "day") + " late", "late"] : [n === 0 ? "Due today" : n === 1 ? "Due tomorrow" : "Due " + nice(t.due), n ? "" : "today"];
  }
  function task(t) {
    var people = t.students.join(", "), s = state(t);
    var row = press("item task" + (t.done ? " done" : ""), function () { about(t); }, el("b", "", t.task),
      line([s, [people || (s[0] ? "" : "Anyone can take it")]]));
    row.dataset.key = "task-" + (t.id || t.task);
    return row;
  }
  function about(t) {
    var box = $("about"), own = actions(t, "task");
    $("about-title").textContent = t.task;
    $("about-body").replaceChildren(facts([["Project", t.paper], ["For", t.students.join(", ") || "Anyone"], when("Due", !t.done && t.due),
      ["Status", t.done ? "Done " + nice(t.done) : t.waiting ? "Waiting for approval" : "To do", t.waiting && !t.done ? "tone amber" : ""]]),
      own || el("p", "secondary", "Only the person who added a task can change it, from the device they used."));
    box.showModal();
  }

  // Tasks needed: one list per project. The arrow closes a list; the page remembers which are closed.
  function folders(rows, searching) {
    var names = [];
    rows.forEach(function (t) { if (!names.includes(t.paper)) names.push(t.paper); });
    return names.map(function (name) {
      var all = rows.filter(function (t) { return t.paper === name; }).sort(byDue);
      return { name: name, open: all.filter(function (t) { return !t.done; }), done: all.filter(function (t) { return t.done; }), at: all[0].where };
    }).sort(function (a, b) {
      return !a.open.length - !b.open.length || !a.name - !b.name || (a.open.length ? byDue(a.open[0], b.open[0]) : 0);
    }).map(function (g) {
      var on = searching || (g.name in shut ? !shut[g.name] : g.open.length > 0), n = g.open.filter(late).length;
      var waits = g.open.filter(function (t) { return t.waiting; }).length;
      var head = press("fold", function () { shut[g.name] = on; keepFor("closed", shut); render(); }, el("h2", "", g.name || "Other tasks"),
        el("span", "chevron"), line([[g.open.length ? count(g.open.length, "task") : "All done"], n ? [n + " late", "late"] : waits ? [waits + " waiting for approval"] : null]));
      head.dataset.key = "fold-" + g.name;
      head.setAttribute("aria-expanded", String(on));
      var box = el("section", "card", null, head);
      if (!on) return box;
      box.append(...g.open.map(task));
      var showDone = searching || !g.open.length || finished[g.name];
      if (showDone) box.append(...g.done.map(task));
      var foot = el("div", "foot", null,
        g.done.length && !showDone ? press("plain", function () { finished[g.name] = true; render(); }, el("span", "", "Show " + g.done.length + " done")) : null,
        g.name && record({ tab: g.at, title: g.name }) ? press("plain take", function () { visit(g.at, g.name); }, el("span", "", "Take me to project"), el("span", "chevron")) : null);
      if (foot.childElementCount) box.appendChild(foot);
      return box;
    });
  }
  function chips(rows) {
    var names = (data.people || []).slice();
    rows.forEach(function (t) { t.students.forEach(function (s) { if (!names.includes(s)) names.push(s); }); });
    if (!names.includes(who)) who = "";
    $("who").replaceChildren.apply($("who"), [""].concat(names).map(function (name) {
      var b = press("", function () { who = name; keepFor("tasks-for", who); render(); }, el("span", "", name || "Everyone"));
      b.dataset.key = "who-" + name;
      b.setAttribute("aria-pressed", String(who === name));
      return b;
    }));
  }

  function button(cls, group, value, inside) {
    var on = pick[group] === value, b = el("button", cls);
    b.type = "button";
    b.dataset.key = group + "-" + value;
    b.setAttribute("aria-pressed", String(on));
    b.append(...inside);
    b.addEventListener("click", function () {
      pick[group] = on ? "" : value;
      if (group === "phase") pick.step = "";
      render();
    });
    return b;
  }

  // On narrow screens each filter group opens below its button.
  function closeFilters(focus) {
    var trigger = $("filters").querySelector('[aria-expanded="true"]');
    if (trigger) {
      trigger.setAttribute("aria-expanded", "false");
      if (focus) trigger.focus({ preventScroll: true });
    }
  }
  document.addEventListener("click", function (e) {
    if (!e.target.closest("#filters")) closeFilters(false);
  });
  document.addEventListener("focusin", function (e) {
    var trigger = $("filters").querySelector('[aria-expanded="true"]');
    if (trigger && !trigger.closest(".filter").contains(e.target)) closeFilters(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeFilters(true);
  });

  function filter(title, group, choices, rows) {
    var options = el("div", "options");
    options.id = "choices-" + group;
    var selected = choices.find(function (c) { return pick[group] === c[0]; });
    var toggle = el("button", "toggle", null, el("span", "", selected[0] === "" ? title : selected[1]), el("span", "chevron"));
    toggle.type = "button";
    toggle.dataset.key = group;
    toggle.setAttribute("aria-controls", options.id);
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-pressed", String(pick[group] !== ""));
    toggle.addEventListener("click", function () {
      var expand = toggle.getAttribute("aria-expanded") === "false";
      closeFilters(false);
      toggle.setAttribute("aria-expanded", String(expand));
    });
    choices.forEach(function (c) {
      var n = rows.filter(function (r) { return c[0] === "" || is[group](r, c[0]); }).length;
      options.appendChild(button("choice " + (c[2] || ""), group, c[0], [
        el("span", "label", c[1]), el("span", "number", n)
      ]));
    });
    var box = el("section", "filter", null, el("h2", "", title), toggle, options);
    box.setAttribute("aria-label", title);
    $("filters").appendChild(box);
  }

  var is = {
    stage: function (r, v) { return r.status === v; }, round: function (r, v) { return r.round === v; },
    checked: unchecked, phase: function (r, v) { return r.phase === v; }, step: function (r, v) { return r.stage === v; },
    going: function (r, v) { return r.status === v; }
  };
  function keep(rows, groups) {
    return rows.filter(function (r) {
      return groups.every(function (g) { return pick[g] === "" || is[g](r, pick[g]); });
    });
  }

  function statusChoices(rows, names) {
    return [["", "All statuses"]].concat(Object.keys(names)
      .filter(function (key) { return rows.some(function (r) { return r.status === key; }); })
      .map(function (key) { return [key, names[key][0], names[key][1] || "grey"]; }));
  }

  function trackerFilters(all, rows) {
    var inRound = keep(rows, ["round", "checked"]);
    statusChoices(all, STAGES).forEach(function (c) {
      var n = c[0] ? inRound.filter(function (r) { return r.status === c[0]; }).length : inRound.length;
      $("counts").appendChild(button("count " + (c[2] || ""), "stage", c[0], [el("b", "", n), el("span", "", c[0] ? c[1] : "All papers")]));
    });
    var top = Math.max.apply(null, all.map(function (r) { return r.round; }));
    var rounds = [["", "All rounds"]];
    for (var r = 0; r <= top; r++) rounds.push([r, roundName(r)]);
    if (top) filter("Round", "round", rounds, keep(rows, ["stage", "checked"]));
    // One button that goes on and off, on phones too, where the filter lists are hidden.
    if (all.length) $("checks").appendChild(button("count", "checked", "no",
      [el("b", "", keep(rows, ["stage", "round"]).filter(unchecked).length), el("span", "", "Not checked today")]));
  }

  function pipelineFilters(all, rows) {
    var inPhase = keep(rows, ["going"]), steps = [["", "All steps"]];
    data.phases.forEach(function (ph) {
      if (ph.name === "Submitted") {  // those papers are on the first page
        var go = el("button", "phase", null, el("span", "num", data.papers.length), el("span", "", ph.name),
          el("span", "description", PHASES[ph.name]));
        go.type = "button";
        go.dataset.key = "phase-submitted";
        go.addEventListener("click", function () { $("tab-tracker").click(); });
        $("phases").appendChild(go);
        return;
      }
      var n = inPhase.filter(function (r) { return r.phase === ph.name; }).length;
      $("phases").appendChild(button("phase", "phase", ph.name, [
        el("span", "num", n), el("span", "", ph.name), el("span", "description", PHASES[ph.name] || "")
      ]));
    });
    Object.keys(data.stage_names).map(Number).forEach(function (i) {
      if (all.some(function (p) { return p.stage === i && (!pick.phase || p.phase === pick.phase); })) {
        steps.push([i, data.stage_names[i]]);
      }
    });
    if (!all.length) return;
    filter("Status", "going", statusChoices(all, GOING), keep(rows, ["phase", "step"]));
    if (steps.length > 1) {
      filter("Step", "step", steps, keep(rows, ["going", "phase"]));
    }
  }

  var views = {
    tracker: { title: "Submission tracker", search: "Search by title, code or journal", groups: ["stage", "round", "checked"], filters: trackerFilters,
      draw: function (rows) {
        return WITH.map(function (g) {
          var some = rows.filter(function (p) { return g[1].includes(p.status); });
          return some.length ? group(some.map(paper), g[0]) : null;
        }).filter(Boolean);
      } },
    tasks: { title: "Tasks needed", search: "Search tasks and projects", groups: [], filters: function () {}, draw: folders },
    pipeline: { title: "Pipeline", search: "Search by title or project code", groups: ["phase", "step", "going"], filters: pipelineFilters,
      draw: function (rows) { return [group(rows.map(project))]; } }
  };

  function record(place) {
    return place && (place.tab === "tracker" ? data.papers : data.projects).find(function (p) { return p.title === place.title; });
  }

  function render() {
    if (!data) return;
    var focused = document.activeElement.dataset.key;
    var one = record(at), view = views[tab], tasks = tab === "tasks", q = $("find").value.trim().toLowerCase();
    if (!one) at = null;
    Object.keys(views).forEach(function (name) {
      $("tab-" + name).setAttribute("aria-pressed", String(tab === name));
    });
    document.body.classList.toggle("inside", !!one);
    $("back").hidden = !one;
    $("back-to").textContent = from === "tasks" ? "Back to tasks" : view.title;
    $("heading").textContent = one ? one.title : view.title;
    $("find").placeholder = view.search;
    $("find").setAttribute("aria-label", view.search);
    document.querySelectorAll(".add").forEach(function (b) { b.hidden = !data.form || !tasks && !b.closest("nav"); });
    document.querySelector("nav").classList.toggle("adds", !!data.form);
    $("filters").replaceChildren();
    $("phases").replaceChildren();
    $("counts").replaceChildren();
    $("checks").replaceChildren();
    $("place").replaceChildren();
    $("who").hidden = !tasks || !!one;
    if (one) {
      $("counts").hidden = $("phases").hidden = $("clear").hidden = $("proposed").hidden = true;
      $("shown").textContent = tab === "tracker" ? stage(one)[0] + " · " + one.journal : where(one);
      var step = tab === "tracker" ? active(one) && one.step : stepOf(one);
      if (step) $("place").appendChild(bar(step, tab === "tracker" ? TRACK.length : steps().length));
      $("papers").className = "one";
      $("papers").replaceChildren.apply($("papers"), detail(one));
      return refocus(focused);
    }
    var all = tab === "tracker" ? data.papers : tasks ? listed("task") : data.projects;
    var thing = tasks ? "task" : "paper";
    if (tasks) chips(all);
    var rows = all.filter(function (r) {
      var fields = tasks ? [r.task, r.paper].concat(r.students) : [r.title, r.code, r.journal || ""];
      return fields.join(" ").toLowerCase().includes(q) && (!tasks || !who || r.students.includes(who));
    });
    $("counts").hidden = tab !== "tracker" || !all.length;
    $("phases").hidden = tab !== "pipeline" || !(all.length || data.papers.length);
    if (all.length || !$("phases").hidden) view.filters(all, rows);

    var shown = keep(rows, view.groups), list = $("papers");
    list.className = tab;
    $("shown").textContent = (shown.length === all.length ? "" : shown.length + " of ") + count(all.length, thing);
    // The counts have their own "All papers", and a line appearing above them would move them under the finger.
    $("clear").hidden = !q && view.groups.every(function (g) { return pick[g] === "" || g === "stage" || g === "checked"; });
    list.replaceChildren.apply(list, shown.length ? view.draw(shown, !!q) : [el("div", "empty", null,
      el("h2", "", all.length ? "No matching " + thing + "s" : "No " + thing + "s yet"),
      el("p", "secondary", all.length ? "Try another person or another word." :
        tasks ? "New tasks will appear here when they’re assigned." :
        "Papers will appear here when they’re added."))]);
    if (tasks) {
      var ideas = listed("topic").filter(function (t) { return (t.topic + " " + t.detail).toLowerCase().includes(q); });
      $("topics").replaceChildren.apply($("topics"), ideas.map(topic));
      $("topic-count").textContent = ideas.length;
    }
    $("proposed").hidden = !tasks || !ideas.length;
    refocus(focused);
  }
  function refocus(key) {
    if (!key) return;
    var again = document.querySelector('[data-key="' + CSS.escape(key) + '"]');
    if (again && !again.offsetWidth && again.closest(".filter")) again = again.closest(".filter").querySelector(".toggle");
    if (again) again.focus({ preventScroll: true });
  }

  // Opening a project adds a step to the browser's history, so the phone's own back gesture closes it again.
  function visit(name, title) {
    down = window.scrollY;
    from = tab;
    at = { tab: name, title: title };
    tab = name;
    history.pushState({ tab: tab, at: at, from: from }, "");
    render();
    window.scrollTo(0, 0);
    $("heading").focus({ preventScroll: true });
  }
  $("back").addEventListener("click", function () {
    if (history.state && history.state.from) return history.back();
    go(tab);
  });
  window.addEventListener("popstate", function (e) {
    var s = e.state || {}, was = at;
    document.querySelectorAll("dialog[open]").forEach(function (d) { d.close(); });
    tab = views[s.tab] ? s.tab : "tracker";
    at = s.at || null;
    from = s.from || null;
    render();
    window.scrollTo(0, at || !was ? 0 : down);
  });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  function go(name) {
    tab = name;
    at = from = null;
    history.replaceState({ tab: tab }, "");
    render();
    window.scrollTo(0, 0);
  }
  function finding(on) {  // on a phone the search box stays away until it is asked for
    document.body.classList.toggle("finding", on);
    $("look").setAttribute("aria-expanded", String(on));
    $("look").setAttribute("aria-label", on ? "Close search" : "Search");
  }
  $("look").addEventListener("click", function () {
    var on = !document.body.classList.contains("finding");
    finding(on);
    if (on) return $("find").focus();
    $("find").value = "";
    render();
  });
  Object.keys(views).forEach(function (name) {
    $("tab-" + name).addEventListener("click", function () {
      if (name !== tab) reset();
      go(name);
    });
  });
  function reset() {
    Object.keys(pick).forEach(function (k) { pick[k] = ""; });
    $("find").value = "";
    finding(false);
  }
  $("clear").addEventListener("click", function () {
    reset();
    who = "";
    keepFor("tasks-for", who);
    render();
    $("heading").focus({ preventScroll: true });
  });

  // The forms send to the person's own Google script, which keeps each message until the app collects it.
  function choices() {
    var people = $("new-people"), papers = $("new-paper");
    people.replaceChildren.apply(people, (data.people || []).map(function (name) {
      var box = el("input");
      box.type = "checkbox";
      box.name = "people";
      box.value = name;
      return el("label", "", null, box, document.createTextNode(name));
    }));
    papers.replaceChildren(new Option("Choose a project", ""));
    papers.required = data.papers.length + data.projects.length > 0;  // a task belongs to a project
    [["Submission tracker", data.papers], ["Pipeline", data.projects]].forEach(function (g) {
      var group = el("optgroup");
      group.label = g[0];
      g[1].forEach(function (p) { group.appendChild(new Option(p.title, p.title)); });
      if (g[1].length) papers.appendChild(group);
    });
  }
  function randomId() {
    return Array.from(crypto.getRandomValues(new Uint8Array(12)), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }
  function fingerprint(id) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)).then(function (hash) {
      return Array.from(new Uint8Array(hash).slice(0, 12), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    });
  }
  var EMAIL = /[^\s@<>()"']+@[^\s@<>()"']+\.[A-Za-z]{2,}/, PHONE = /\+?\d[\d\s().-]{7,}\d/g;
  function personal(text) {
    return EMAIL.test(text) || (text.match(PHONE) || []).some(function (n) { return n.replace(/\D/g, "").length >= 9; });
  }
  // forms.task(), forms.topic() open an empty form; with something this browser sent, they change it. forms.gone() deletes.
  var forms = {};
  $("about-close").addEventListener("click", function () { $("about").close(); });
  $("to-topic").addEventListener("click", function () { $("new-task").close(); forms.topic(); });
  document.querySelectorAll("dialog:not(#about)").forEach(function (box) {
    var form = box.querySelector("form"), sent = box.querySelector(".sent"), kind = form.dataset.kind;
    var button = form.querySelector("[type=submit]"), problem = form.querySelector(".problem"), title = form.querySelector("h2");
    var words = [title.textContent, button.textContent], id = "", old = null, row = null;
    function say(text) { problem.textContent = text; problem.hidden = false; }
    function field(name, value) { form.elements[name].value = value || ""; }
    function label() { return kind === "gone" ? "Delete" : old ? "Save changes" : words[1]; }
    forms[kind] = function (m, r) {
      if (m || old || !id || sent && !sent.hidden) {  // a new form that was closed half-way keeps what was written
        form.reset();
        if (kind === "task") choices();
        id = m ? m.id : randomId();
      }
      if (kind === "task" && !m && at && !form.elements.paper.value) form.elements.paper.value = at.title;
      old = m || null;
      row = r;
      if (kind === "gone") $("gone-what").textContent = "“" + (r.task || r.topic) + "” will leave this page for everyone.";
      else {
        title.textContent = m ? "Edit " + kind : words[0];
        if (m) {
          field("text", r.task || r.topic);
          if (kind === "topic") { field("detail", r.detail); field("name", m.values.name); }
          else {
            field("paper", r.paper);
            field("due", r.due);
            form.querySelectorAll("[name=people]").forEach(function (p) { p.checked = r.students.includes(p.value); });
          }
        }
      }
      button.textContent = label();
      form.hidden = false;
      problem.hidden = true;
      if (sent) sent.hidden = true;
      box.showModal();
    };
    box.querySelectorAll(".close").forEach(function (c) { c.addEventListener("click", function () { box.close(); }); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (button.disabled) return;
      var given = new FormData(form), values = { people: given.getAll("people") }, was = old, shown = row, key = id;
      given.forEach(function (v, k) { if (k !== "people") values[k] = v.trim(); });
      if (personal((values.text || "") + " | " + (values.detail || ""))) {
        return say("Leave out email addresses and phone numbers. Everyone can read this page.");
      }
      button.disabled = true;
      button.textContent = "Sending…";
      problem.hidden = true;
      Promise.all([send(Object.assign({ id: key, kind: kind }, values)), fingerprint(key)])
        .then(function (done) {
          var m = was;
          if (!m && !values.website) mine.push(m = { id: key, kind: kind, shown: done[1] });
          if (m) {
            m.sent = done[0];
            m.settled = false;
            if (kind === "gone") m.gone = true;
            else { m.values = values; m.waiting = true; }
          }
          save();
          if (!was) {  // neither a filter nor a closed list may hide what was just sent
            reset();
            if (who && !(values.people || []).includes(who)) who = "";
            if (!at && kind !== "gone") tab = "tasks";
          }
          if (kind === "task") { delete shut[values.paper]; keepFor("closed", shut); }
          render();
          if (!sent || was) return box.close();
          form.hidden = true;
          sent.hidden = false;
          sent.querySelector("button").focus();
        })
        .catch(function (error) { say(why(error) + (kind === "gone" ? "" : " What you wrote is still here.")); })
        .finally(function () { button.disabled = false; button.textContent = label(); });
    });
  });
  document.querySelectorAll(".add").forEach(function (b) {
    b.addEventListener("click", function () { forms[b.dataset.kind](); });
  });

  function load() {  // the changing address gets past copies that GitHub's servers keep for some minutes
    return fetch("status.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function show(d) {
    data = d;
    document.body.classList.add("ready");
    settle();
    document.title = $("site-title").textContent = d.title || "MENA Finance and Governance Lab";
    $("updated").textContent = $("updated-too").textContent = "Updated " + new Date(d.generated).toLocaleString("en-GB",
      { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    $("updated").title = "Last updated " + new Date(d.generated).toLocaleString("en-GB");
  }
  function news() {
    if (!data || document.hidden || document.querySelector("dialog[open], .own button:disabled")) return;
    load().then(function (d) {
      if (new Date(d.generated) <= new Date(data.generated) || document.querySelector("dialog[open], .own button:disabled")) return;
      show(d);
      render();
    }).catch(function () { /* offline: what is on the page stays, and the next turn tries again */ });
  }
  load()
    .then(function (d) {
      show(d);
      var code = new URLSearchParams(location.search).get("code");
      if (code) {
        $("find").value = code;
        finding(true);
        var here = function (r) { return r.code && r.code.toLowerCase() === code.toLowerCase(); };
        var sent = d.papers.find(here), found = sent || d.projects.find(here);
        if (found) {
          tab = sent ? "tracker" : "pipeline";
          at = { tab: tab, title: found.title };
          $("find").value = "";
          finding(false);
        }
      } else if (history.state && views[history.state.tab]) {  // the page was reloaded
        tab = history.state.tab;
        at = history.state.at || null;
        from = history.state.from || null;
      }
      $("find").addEventListener("input", render);
      render();
      setInterval(news, 30000);
      document.addEventListener("visibilitychange", news);
    })
    .catch(function () { $("shown").textContent = "The papers could not be loaded. Try again later."; });
})();
