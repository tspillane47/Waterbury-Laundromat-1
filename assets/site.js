/* Shared page behavior.
   Add a home-page photo by appending to SLIDES:
   { src: "images/your-photo.jpg", alt: "Short description", caption: "Short caption" } */
var SLIDES = [
  { src: "images/mural-wall.jpg", alt: "Hand painted mural inside the laundromat", caption: "Hand painted mural" },
  { src: "images/neon-sign.jpg", alt: "Stay Fresh neon sign", caption: "Stay Fresh neon sign" },
  { src: "images/hours-window.jpg", alt: "Hours posted in the front window", caption: "Hours in the window" },
  { src: "images/machines-wide.png", alt: "Row of front load washers", caption: "Front load washers" },
  { src: "images/exterior-day.png", alt: "Storefront on a sunny day", caption: "The storefront in daylight" },
  { src: "images/exterior-night.webp", alt: "Storefront lit at night", caption: "The storefront at night" },
  { src: "images/interior-lounge.jpg", alt: "Lounge chairs inside the laundromat", caption: "The lounge inside" }
];

(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function partsOf(date) {
    var list = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    }).formatToParts(date);
    var map = {};
    var i;
    for (i = 0; i < list.length; i++) map[list[i].type] = list[i].value;
    var hour = parseInt(map.hour, 10);
    if (hour === 24) hour = 0;
    return {
      year: parseInt(map.year, 10),
      month: parseInt(map.month, 10),
      day: parseInt(map.day, 10),
      hour: hour,
      minute: parseInt(map.minute, 10),
      second: parseInt(map.second, 10)
    };
  }

  function zoneOffset(utcMs) {
    var p = partsOf(new Date(utcMs));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - utcMs;
  }

  function previewDate() {
    var params = new URLSearchParams(window.location.search);
    var time = params.get("time");
    var date = params.get("date");
    if (!time && !date) return new Date();
    var now = partsOf(new Date());
    var dateText = date || (now.year + "-" + String(now.month).padStart(2, "0") + "-" + String(now.day).padStart(2, "0"));
    var timeText = time || (String(now.hour).padStart(2, "0") + ":" + String(now.minute).padStart(2, "0"));
    var bits = dateText.split("-");
    var hm = timeText.split(":");
    var y = parseInt(bits[0], 10);
    var m = parseInt(bits[1], 10);
    var d = parseInt(bits[2], 10);
    var h = parseInt(hm[0], 10);
    var mi = parseInt(hm[1], 10) || 0;
    var utc = Date.UTC(y, m - 1, d, h, mi, 0);
    var i;
    for (i = 0; i < 3; i++) utc = Date.UTC(y, m - 1, d, h, mi, 0) - zoneOffset(utc);
    return new Date(utc);
  }

  function updateBadges() {
    var p = partsOf(previewDate());
    var mins = p.hour * 60 + p.minute;
    var open = mins >= 6 * 60 && mins < 21 * 60;
    var label = open ? "Open now, closes at 9pm" : "Closed, opens at 6am";
    var badges = document.querySelectorAll("[data-open-badge]");
    var i, text;
    for (i = 0; i < badges.length; i++) {
      badges[i].classList.toggle("is-open", open);
      badges[i].classList.toggle("is-closed", !open);
      text = badges[i].querySelector("[data-open-text]");
      if (text) text.textContent = label;
    }
  }

  updateBadges();
  window.setInterval(updateBadges, 60000);

  var page = document.body.getAttribute("data-page");
  var navLinks = document.querySelectorAll("[data-nav]");
  var n, current;
  for (n = 0; n < navLinks.length; n++) {
    if (navLinks[n].getAttribute("data-nav") === page) {
      navLinks[n].setAttribute("aria-current", "page");
      current = navLinks[n];
    }
  }
  if (current) {
    var scroller = current.parentElement;
    if (scroller && scroller.classList.contains("nav-scroll")) {
      var delta = current.offsetLeft - (scroller.clientWidth - current.offsetWidth) / 2;
      scroller.scrollLeft = delta > 0 ? delta : 0;
    }
  }

  var revealNodes = document.querySelectorAll(".reveal");
  if (reduce || !("IntersectionObserver" in window)) {
    for (n = 0; n < revealNodes.length; n++) revealNodes[n].classList.add("is-visible");
  } else {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0 });
    for (n = 0; n < revealNodes.length; n++) observer.observe(revealNodes[n]);
  }

  var slider = document.querySelector("[data-slider]");
  if (slider && window.SLIDES) buildSlider(slider, reduce);

  var reviewRoot = document.getElementById("reviews");
  if (reviewRoot) renderReviews(reviewRoot);

  function buildSlider(root, reduceMotion) {
    var track = root.querySelector(".slider-track");
    var dots = root.querySelector(".slider-dots");
    var timer = 0;
    var i, slide, img, cap, dot;
    for (i = 0; i < SLIDES.length; i++) {
      slide = document.createElement("figure");
      slide.className = "slide";
      img = document.createElement("img");
      img.src = SLIDES[i].src;
      img.alt = SLIDES[i].alt;
      img.decoding = "async";
      if (i > 0) img.loading = "lazy";
      cap = document.createElement("figcaption");
      cap.textContent = SLIDES[i].caption;
      slide.appendChild(img);
      slide.appendChild(cap);
      track.appendChild(slide);
      dot = document.createElement("button");
      dot.type = "button";
      dot.className = "slider-dot";
      dot.setAttribute("aria-label", "Show photo " + (i + 1));
      dot.setAttribute("data-index", String(i));
      dots.appendChild(dot);
    }
    function go(index) {
      var slides = track.children;
      var next = (index + slides.length) % slides.length;
      track.scrollTo({ left: slides[next].offsetLeft, behavior: reduceMotion ? "auto" : "smooth" });
    }
    function currentIndex() {
      var slides = track.children;
      var best = 0;
      var bestDelta = Infinity;
      var left = track.getBoundingClientRect().left;
      var c, delta;
      for (c = 0; c < slides.length; c++) {
        delta = Math.abs(slides[c].getBoundingClientRect().left - left);
        if (delta < bestDelta) {
          bestDelta = delta;
          best = c;
        }
      }
      return best;
    }
    function mark() {
      var active = currentIndex();
      var buttons = dots.children;
      var b;
      for (b = 0; b < buttons.length; b++) buttons[b].setAttribute("aria-current", b === active ? "true" : "false");
    }
    root.querySelector(".slider-next").addEventListener("click", function () { go(currentIndex() + 1); });
    root.querySelector(".slider-prev").addEventListener("click", function () { go(currentIndex() - 1); });
    dots.addEventListener("click", function (event) {
      var button = event.target.closest("button");
      if (!button) return;
      go(parseInt(button.getAttribute("data-index"), 10));
    });
    track.addEventListener("scroll", function () { window.requestAnimationFrame(mark); }, { passive: true });
    mark();
    function stop() {
      if (!timer) return;
      window.clearInterval(timer);
      timer = 0;
    }
    function start() {
      if (reduceMotion || timer || document.hidden) return;
      timer = window.setInterval(function () { go(currentIndex() + 1); }, 5500);
    }
    root.addEventListener("pointerenter", stop);
    root.addEventListener("pointerleave", start);
    root.addEventListener("pointerdown", stop);
    root.addEventListener("pointerup", start);
    root.addEventListener("pointercancel", start);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop();
      else start();
    });
    start();
  }

  function renderReviews(root) {
    var list = root.querySelector(".review-list");
    var items = window.REVIEWS;
    var i, card, quote, by, first;
    if (!list || !items || !items.length) return;
    list.hidden = false;
    for (i = 0; i < items.length; i++) {
      if (!items[i] || !items[i].text) continue;
      first = String(items[i].name || "").trim().split(/\s+/)[0];
      card = document.createElement("figure");
      card.className = "quote";
      quote = document.createElement("blockquote");
      quote.textContent = items[i].text;
      card.appendChild(quote);
      if (first) {
        by = document.createElement("figcaption");
        by.textContent = first;
        card.appendChild(by);
      }
      list.appendChild(card);
    }
  }
})();
