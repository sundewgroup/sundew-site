/* Sundew: mobile menu and the inquiry form. No dependencies. */
(function () {
  "use strict";
  var cfg = window.SUNDEW || {};

  var header = document.querySelector(".site-header");
  var toggle = document.querySelector(".menu-toggle");
  function setMenu(open) {
    header.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    document.body.classList.toggle("menu-open", open);
  }
  if (header && toggle) {
    toggle.addEventListener("click", function () { setMenu(!header.classList.contains("open")); });
    header.querySelectorAll(".nav a").forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") setMenu(false); });
  }

  /* Header hairline and the phone booking bar appear once you start scrolling. */
  var bar = document.querySelector(".cta-bar");
  function onScroll() {
    var y = window.scrollY;
    if (header) header.classList.toggle("scrolled", y > 8);
    if (bar) bar.classList.toggle("show", y > 420 && (window.innerHeight + y) < document.body.scrollHeight - 260);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* Fade sections in as they scroll into view. */
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("in"); });
  }

  /* Drag the photo strip with a mouse (touch scrolls natively). */
  document.querySelectorAll(".strip").forEach(function (strip) {
    var down = false, startX = 0, startScroll = 0, moved = false;
    strip.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse") return;
      down = true; moved = false; startX = e.clientX; startScroll = strip.scrollLeft;
    });
    window.addEventListener("pointermove", function (e) {
      if (!down) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 4) { moved = true; strip.classList.add("dragging"); }
      strip.scrollLeft = startScroll - dx;
    });
    window.addEventListener("pointerup", function () { down = false; strip.classList.remove("dragging"); });
    strip.addEventListener("click", function (e) { if (moved) e.preventDefault(); }, true);
  });

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  /* Buttons such as "Apply for a membership" pick the matching topic in the form. */
  var params = new URLSearchParams(location.search);
  var topic = document.getElementById("f-topic");
  if (topic && params.get("topic")) topic.value = params.get("topic");

  var form = document.getElementById("inquiry");
  if (!form) return;
  var status = form.querySelector(".status");
  function say(msg) { status.textContent = msg; }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var bad = null;
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      var ok = el.checkValidity();
      el.setAttribute("aria-invalid", ok ? "false" : "true");
      if (!ok && !bad) bad = el;
    });
    if (bad) { say("Please fill in your name, email, message and what we can help with."); bad.focus(); return; }

    var data = new FormData(form);
    if (data.get("company")) return; /* spam trap */

    if (cfg.formEndpoint) {
      say("Sending…");
      fetch(cfg.formEndpoint, { method: "POST", body: data, headers: { Accept: "application/json" } })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            if (!r.ok) throw new Error(j.error || "");
            form.reset(); say("Thank you. We'll reply within 24 hours.");
          });
        })
        .catch(function (err) { say((err && err.message) || ("That didn't send. Please email " + cfg.email + ".")); });
      return;
    }

    var lines = [
      "Name: " + data.get("first") + " " + data.get("last"),
      "Email: " + data.get("email"),
      "Phone: " + (data.get("phone") || ""),
      "Help with: " + data.get("topic"),
      "Event or wedding date: " + (data.get("date") || ""),
      "",
      data.get("message")
    ];
    location.href = "mailto:" + cfg.email + "?subject=" + encodeURIComponent("Sundew inquiry: " + data.get("topic")) + "&body=" + encodeURIComponent(lines.join("\n"));
    say("Your email app should now be open with your message ready to send.");
  });
})();
