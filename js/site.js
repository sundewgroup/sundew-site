/* Sundew: mobile menu and the inquiry form. No dependencies. */
(function () {
  "use strict";
  var cfg = window.SUNDEW || {};

  var header = document.querySelector(".site-header");
  var toggle = document.querySelector(".menu-toggle");
  if (header && toggle) {
    toggle.addEventListener("click", function () {
      var open = header.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      document.body.style.overflow = open ? "hidden" : "";
    });
  }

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
