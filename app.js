// Insert all data as text, including titles and journal names.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var data = null, tab = "tracker", open = {};
  var pick = { stage: "", round: "", phase: "", step: "", going: "", who: "", state: "" };

  // status -> what a student reads, badge colour, one plain sentence. Order is the order of the buttons.
  var STAGES = {
    preparing: ["Getting ready", "", "We are preparing it for a journal."],
    technical_check: ["Just submitted", "blue", "The journal is checking the files before an editor reads it."],
    with_editor: ["With editor", "blue", "The editor is deciding what happens next."],
    under_review: ["Under review", "blue", "Reviewers are checking the paper and preparing their comments."],
    revise: ["Being revised", "amber", "The reviewers asked for changes and we are making them."],
    rejected: ["Rejected", "red", "We’re choosing a new journal."],
    accepted: ["Accepted", "green", "The journal has agreed to publish it."],
    published: ["Published", "green", "The paper is now available to read."],
    withdrawn: ["Withdrawn", "", "We took it back from the journal."],
    retired: ["Retired", "", "We have stopped working on this paper."]
  };
  var ANY = "*";  // the "who" filter for tasks that anyone can take
  var TRACK = ["Checks", "Editor", "Reviewers", "Decision"];
  var PHASES = {
    "On hold": "Resting for a while", "Conceptualization": "Shaping the question",
    "Literature review": "Reading other papers", "Methodology": "Planning the tests",
    "Data collection": "Gathering and checking", "Analysis": "Running the tests",
    "Writing": "Writing the paper", "Review": "Checking the draft", "Ready": "Ready to submit", "Submitted": "With a journal"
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

  function identity(p, subtitle) {
    return el("div", "identity", null, el("h2", "", p.title),
      subtitle ? el("p", "secondary", subtitle) : null,
      p.note ? el("p", "note", p.note) : null,
      p.code ? el("span", "code", p.code) : null);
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

  function paper(p, key) {
    var s = stage(p);
    var active = ["technical_check", "with_editor", "under_review", "revise"].includes(p.status);
    var state = el("div", "state", null, badge(s[0] + (p.round ? " · R" + p.round : ""), s[1]),
      p.since ? el("span", "secondary", "Since " + nice(p.since)) : null);
    var ago = p.last_checked ? -daysTo(p.last_checked) : null;
    if (ago !== null) state.appendChild(el("span", "secondary", ago <= 0 ? "Checked today" : "Checked " + count(ago, "day") + " ago"));
    var who = identity(p, p.journal);
    if (p.past.length) who.appendChild(el("p", "secondary tried", "Tried before: " + p.past.map(function (h) { return h.journal; }).join(", ")));
    var content = [who, state,
      active ? progress(p, s[1]) : el("p", "meaning", s[2])];
    var info = el("div", "info");
    if (active) info.appendChild(el("p", "", s[2]));
    if (p.last_checked) {
      info.appendChild(el("p", "secondary", "Last checked " + nice(p.last_checked) +
        " (" + (ago <= 0 ? "today" : count(ago, "day") + " ago") + ")"));
    } else if (active) {
      info.appendChild(el("p", "secondary", "Not checked yet"));
    }
    if (p.past.length) {
      var history = el("ul", "history");
      p.past.forEach(function (h) {
        history.appendChild(el("li", "", null, el("span", "", h.journal),
          el("span", "secondary", h.outcome + (h.decided ? " · " + nice(h.decided, { month: "short", year: "numeric" }) : ""))));
      });
      info.append(el("h3", "", "Previous journals"), history);
    }
    if (!info.childElementCount) {
      var row = el("article", "row");
      row.append(...content);
      return row;
    }
    var summary = el("summary", "row", null, ...content);
    summary.appendChild(el("span", "chevron", null, el("span", "sr-only", "Submission details")));
    var details = el("details", "paper", null, summary, info);
    remember(details, "paper-" + key);
    return el("article", "", null, details);
  }

  function remember(details, key) {
    details.open = !!open[key];
    details.addEventListener("toggle", function () { open[key] = details.open; });
  }

  function expected(name, when) {
    if (!when) return null;
    var left = daysTo(when);
    return el("div", "date", null, el("span", "", name + " " + nice(when)),
      el("span", left < 0 ? "late" : left === 0 ? "today" : "secondary",
        left === 0 ? "Today" : left > 0 ? count(left, "day") + " left" : count(-left, "day") + " late"));
  }

  function project(p, key) {
    var g = going(p), dates = el("div", "dates", null,
      expected("Next update", p.next_update), expected("Deadline", p.deadline));
    if (!dates.childElementCount) dates.appendChild(el("span", "secondary", "No dates set"));
    var paper = identity(p);
    if (p.priority != null) paper.prepend(el("span", "priority", "Priority " + p.priority));
    var phase = el("div", "phase-name", null, el("strong", "", p.phase),
      el("p", "secondary", p.stage ? p.stage_name : PHASES[p.phase]));
    var card = el("article", "row", null, paper, badge(g[0], g[1]), phase, dates);
    if (p.stage) {
      phase.appendChild(el("p", "explanation", SAYS[p.stage - 1]));
      var list = el("ol", "steps");
      for (var i = 1; i <= p.stages; i++) {
        var done = i < p.stage || p.status === "complete";
        var li = el("li", done ? "past" : i === p.stage ? "now" : "",
          data.stage_names[i] + (done ? " (done)" : i === p.stage ? " (now)" : ""));
        if (!done && i === p.stage) li.setAttribute("aria-current", "step");
        list.appendChild(li);
      }
      var more = el("details", "more", null, el("summary", "plain", null,
        el("span", "closed", "See all steps"), el("span", "opened", "Hide steps"), el("span", "chevron")),
        list);
      remember(more, "steps-" + key);
      phase.prepend(el("span", "step-count", "Step " + p.stage + " of " + p.stages));
      card.appendChild(more);
    }
    return card;
  }

  function task(t) {
    var late = !t.done && t.due && daysTo(t.due) < 0;
    var job = el("div", "job", null, el("h2", "", t.task));
    if (t.paper) {
      var see = el("button", "plain paper-link", t.paper);
      see.type = "button";
      see.setAttribute("aria-label", "View paper, " + t.paper);
      see.addEventListener("click", function () {
        reset();
        $("find").value = t.paper;
        go(t.where);
        $("heading").focus({ preventScroll: true });
      });
      job.appendChild(see);
    }
    var people = el("div", "people", null, el("span", "sr-only", "Assigned to "));
    t.students.forEach(function (s) { people.appendChild(el("span", "initials", s)); });
    if (!t.students.length) people.appendChild(el("span", "", "Anyone"));
    var state = t.done ? badge("Done", "green") : late ? badge("Late", "red") : badge("To do", "blue");
    var date = t.done ? el("div", "date", null, el("span", "", "Done " + nice(t.done)),
      t.due ? el("span", "secondary", "Due " + nice(t.due)) : null) :
      expected("Due", t.due) || el("span", "secondary", "No due date");
    return el("article", "row", null, job, people, state, el("div", "dates", null, date));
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
    phase: function (r, v) { return r.phase === v; }, step: function (r, v) { return r.stage === v; },
    going: function (r, v) { return r.status === v; },
    who: function (r, v) { return v === ANY ? !r.students.length : r.students.indexOf(v) >= 0; },
    state: function (r, v) { return (r.done ? "done" : "todo") === v; }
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
    filter("Status", "stage", statusChoices(all, STAGES), keep(rows, ["round"]));
    var top = Math.max.apply(null, all.map(function (r) { return r.round; }));
    var rounds = [["", "All rounds"]];
    for (var r = 0; r <= top; r++) rounds.push([r, roundName(r)]);
    filter("Round", "round", rounds, keep(rows, ["stage"]));
  }

  function taskFilters(all, rows) {
    var names = [];
    all.forEach(function (t) { t.students.forEach(function (s) { if (!names.includes(s)) names.push(s); }); });
    var who = [["", "All people"]].concat(names.sort().map(function (s) { return [s, s]; }));
    if (all.some(function (t) { return !t.students.length; })) who.push([ANY, "Anyone"]);
    filter("Assigned to", "who", who, keep(rows, ["state"]));
    filter("Status", "state", [["", "All tasks"], ["todo", "To do", "blue"], ["done", "Done", "green"]], keep(rows, ["who"]));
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
    tracker: { title: "Journal submissions", search: "Search by title, code or journal",
      groups: ["stage", "round"], filters: trackerFilters, draw: paper,
      columns: ["Paper & journal", "Status", "Journal progress"] },
    tasks: { title: "Tasks needed", search: "Search tasks",
      groups: ["who", "state"], filters: taskFilters, draw: task,
      columns: ["Task & paper", "Assigned to", "Status", "Due date"] },
    pipeline: { title: "Research pipeline", search: "Search by title or project code",
      groups: ["phase", "step", "going"], filters: pipelineFilters, draw: project,
      columns: ["Paper", "Status", "Phase", "Key dates"] }
  };

  function render() {
    if (!data) return;
    var focused = document.activeElement.dataset.key;
    var view = views[tab], tasks = tab === "tasks", q = $("find").value.trim().toLowerCase();
    var all = tab === "tracker" ? data.papers : tasks ? data.tasks || [] : data.projects;
    var thing = tasks ? "task" : "paper";
    var rows = all.filter(function (r) {
      var fields = tasks ? [r.task, r.paper].concat(r.students) : [r.title, r.code, r.journal || ""];
      return fields.join(" ").toLowerCase().includes(q);
    });
    Object.keys(views).forEach(function (name) {
      $("tab-" + name).setAttribute("aria-pressed", String(tab === name));
    });
    $("heading").textContent = view.title;
    $("find").placeholder = view.search;
    $("find").setAttribute("aria-label", view.search);
    document.querySelectorAll(".add").forEach(function (b) { b.hidden = !tasks || !data.form; });
    $("filters").replaceChildren();
    $("phases").replaceChildren();
    $("phases").hidden = tab !== "pipeline" || !(all.length || data.papers.length);
    if (all.length || !$("phases").hidden) view.filters(all, rows);

    var shown = keep(rows, view.groups), list = $("papers");
    list.replaceChildren();
    list.className = tab;
    $("shown").textContent = (shown.length === all.length ? "" : shown.length + " of ") + count(all.length, thing);
    $("clear").hidden = !q && view.groups.every(function (g) { return pick[g] === ""; });
    if (shown.length) {
      var labels = el("div", "columns");
      view.columns.forEach(function (name) { labels.appendChild(el("span", "", name)); });
      list.appendChild(labels);
      shown.forEach(function (r) { list.appendChild(view.draw(r, all.indexOf(r))); });
    } else {
      list.appendChild(el("div", "empty", null,
        el("h2", "", all.length ? "No matching " + thing + "s" : "No " + thing + "s yet"),
        el("p", "secondary", all.length ? "Try a different search or clear the filters." :
          tasks ? "New tasks will appear here when they’re assigned." :
          "Papers will appear here when they’re added.")));
    }
    if (focused) {
      var again = document.querySelector('[data-key="' + CSS.escape(focused) + '"]');
      if (again && !again.offsetWidth) again = again.closest(".filter").querySelector(".toggle");
      if (again) again.focus({ preventScroll: true });
    }
  }

  function go(name) {
    tab = name;
    render();
    window.scrollTo(0, 0);
  }
  Object.keys(views).forEach(function (name) {
    $("tab-" + name).addEventListener("click", function () {
      if (name !== tab) reset();
      go(name);
    });
  });
  function reset() {
    Object.keys(pick).forEach(function (k) { pick[k] = ""; });
    $("find").value = "";
  }
  $("clear").addEventListener("click", function () {
    reset();
    render();
    $("find").focus();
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
    papers.replaceChildren(new Option("No specific paper", ""));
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
  document.querySelectorAll(".add").forEach(function (b) {
    var box = $(b.dataset.form), form = box.querySelector("form"), sent = box.querySelector(".sent");
    var send = form.querySelector("[type=submit]"), problem = form.querySelector(".problem"), label = send.textContent, id = "";
    b.addEventListener("click", function () {
      if (!sent.hidden || !id) {  // a new form; one that was closed half-way keeps what was written
        form.reset();
        if (form.dataset.kind === "task") choices();
        id = randomId();
      }
      form.hidden = false;
      sent.hidden = problem.hidden = true;
      box.showModal();
    });
    box.querySelectorAll(".close").forEach(function (c) { c.addEventListener("click", function () { box.close(); }); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (send.disabled) return;
      var values = new FormData(form), message = { id: id, kind: form.dataset.kind, people: values.getAll("people") };
      values.forEach(function (v, k) { if (k !== "people") message[k] = v; });
      send.disabled = true;
      send.textContent = "Sending…";
      problem.hidden = true;
      // Plain text, because Google's scripts cannot answer the check a browser makes before sending JSON.
      fetch(data.form, { method: "POST", body: JSON.stringify(message), headers: { "Content-Type": "text/plain;charset=utf-8" },
        credentials: "omit", signal: AbortSignal.timeout(40000) })
        .then(function (r) { return r.json(); })
        .then(function (answer) {
          if (!answer.ok) throw new Error(answer.error);
          form.hidden = true;
          sent.hidden = false;
          sent.querySelector("button").focus();
        })
        .catch(function (error) {
          problem.textContent = error.message === "full" ? "Too many messages are waiting right now. Try again in an hour." :
            "It wasn’t sent. Check your connection and try again. What you wrote is still here.";
          problem.hidden = false;
        })
        .finally(function () { send.disabled = false; send.textContent = label; });
    });
  });

  fetch("status.json", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      data = d;
      document.title = $("site-title").textContent = d.title || "Our research";
      $("updated").textContent = "Updated " + new Date(d.generated).toLocaleString("en-GB",
        { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      $("updated").title = "Last updated " + new Date(d.generated).toLocaleString("en-GB");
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
