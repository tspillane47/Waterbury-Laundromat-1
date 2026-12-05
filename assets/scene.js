/* Photographic storefront scene for the home hero.
   Sun position uses the NOAA solar calculator for Waterbury, Vermont.
   Clock is America/New_York. Preview with ?time=HH:MM and ?date=YYYY-MM-DD.
   ?debug=1 draws the sky mask, a grid, light markers, and the readout.

   Hero photographs:
   Point these at matched WebP frames when they exist:
     images/hero/day.webp
     images/hero/dusk.webp
     images/hero/night.webp
   dusk: null paints warm amber and rose washes over the day photo.
   TODO: images/hero/day.jpg, images/hero/dusk.jpg, and images/hero/night.jpg
   are not in the repo yet. Until then the scene uses the real exterior photos. */
var PHOTOS = {
  day: "images/exterior-day.png",
  dusk: null,
  night: "images/exterior-night.webp"
};

/* Roof ridge, percent down each source photo. The sky mask stays above this. */
var PEAKS = { day: 22, night: 5.5 };

/* Light hotspots, percentages of the NIGHT photograph. Tune with ?debug=1.
   Day and night are different crops, so these follow the night frame. */
var LIGHTS = [
  { name: "Sign", x: 50, y: 25.5, w: 32, h: 12 },
  { name: "Lamps", x: 50, y: 36, w: 16, h: 6 },
  { name: "Left window", x: 10, y: 72, w: 14, h: 24 },
  { name: "Center window", x: 34, y: 71, w: 28, h: 26 },
  { name: "Right window", x: 68, y: 71, w: 24, h: 26 }
];

var LAT = 44.337;
var LON = -72.756;
var RAD = Math.PI / 180;
var DEG = 180 / Math.PI;

(function () {
  var root = null;
  var preview = { time: "", date: "" };
  var debug = false;
  var reduce = false;
  var last = null;

  function hash(n) {
    var x = Math.sin(n * 127.1) * 43758.5453;
    return x - Math.floor(x);
  }

  function smoothstep(a, b, x) {
    var t = (x - a) / (b - a);
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    return t * t * (3 - 2 * t);
  }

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
    var asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return asUTC - utcMs;
  }

  function zonedToUtc(y, m, d, h, mi) {
    var utc = Date.UTC(y, m - 1, d, h, mi, 0);
    var i;
    for (i = 0; i < 3; i++) utc = Date.UTC(y, m - 1, d, h, mi, 0) - zoneOffset(utc);
    return new Date(utc);
  }

  function julianDay(date) {
    var y = date.getUTCFullYear();
    var m = date.getUTCMonth() + 1;
    var d = date.getUTCDate() + (date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600) / 24;
    if (m <= 2) {
      y -= 1;
      m += 12;
    }
    var A = Math.floor(y / 100);
    var B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }

  function geomMeanLong(t) {
    var L0 = 280.46646 + t * (36000.76983 + t * 0.0003032);
    return ((L0 % 360) + 360) % 360;
  }

  function geomMeanAnomaly(t) {
    return 357.52911 + t * (35999.05029 - 0.0001537 * t);
  }

  function eccentricity(t) {
    return 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  }

  function eqOfCenter(t) {
    var m = geomMeanAnomaly(t) * RAD;
    return Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * m) * (0.019993 - 0.000101 * t) + Math.sin(3 * m) * 0.000289;
  }

  function appLong(t) {
    var omega = 125.04 - 1934.136 * t;
    return geomMeanLong(t) + eqOfCenter(t) - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  }

  function obliquity(t) {
    var seconds = 21.448 - t * (46.815 + t * (0.00059 - t * 0.001813));
    var e0 = 23 + (26 + seconds / 60) / 60;
    var omega = 125.04 - 1934.136 * t;
    return e0 + 0.00256 * Math.cos(omega * RAD);
  }

  function declination(t) {
    var e = obliquity(t);
    return DEG * Math.asin(Math.sin(e * RAD) * Math.sin(appLong(t) * RAD));
  }

  function equationOfTime(t) {
    var epsilon = obliquity(t);
    var l0 = geomMeanLong(t);
    var e = eccentricity(t);
    var m = geomMeanAnomaly(t);
    var y = Math.tan((epsilon * RAD) / 2);
    y *= y;
    var eot = y * Math.sin(2 * l0 * RAD) - 2 * e * Math.sin(m * RAD) + 4 * e * y * Math.sin(m * RAD) * Math.cos(2 * l0 * RAD) - 0.5 * y * y * Math.sin(4 * l0 * RAD) - 1.25 * e * e * Math.sin(2 * m * RAD);
    return DEG * eot * 4;
  }

  function solarAt(date) {
    var jd = julianDay(date);
    var T = (jd - 2451545) / 36525;
    var eqTime = equationOfTime(T);
    var dec = declination(T);
    var minutesUTC = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
    var tst = minutesUTC + eqTime + 4 * LON;
    tst = ((tst % 1440) + 1440) % 1440;
    var ha = tst / 4 - 180;
    if (ha < -180) ha += 360;
    var latR = LAT * RAD;
    var decR = dec * RAD;
    var haR = ha * RAD;
    var csz = Math.sin(latR) * Math.sin(decR) + Math.cos(latR) * Math.cos(decR) * Math.cos(haR);
    if (csz > 1) csz = 1;
    if (csz < -1) csz = -1;
    var zenith = DEG * Math.acos(csz);
    var azimuth;
    var azDenom = Math.cos(latR) * Math.sin(zenith * RAD);
    if (Math.abs(azDenom) > 0.001) {
      var azRad = (Math.sin(latR) * Math.cos(zenith * RAD) - Math.sin(decR)) / azDenom;
      if (azRad > 1) azRad = 1;
      if (azRad < -1) azRad = -1;
      azimuth = 180 - DEG * Math.acos(azRad);
      if (ha > 0) azimuth = -azimuth;
    } else {
      azimuth = LAT > 0 ? 180 : 0;
    }
    if (azimuth < 0) azimuth += 360;
    var elevation = 90 - zenith;
    var te = Math.tan(elevation * RAD);
    var ref = 0;
    if (elevation <= 85) {
      if (elevation > 5) ref = (58.1 / te - 0.07 / (te * te * te) + 0.000086 / (te * te * te * te * te)) / 3600;
      else if (elevation > -0.575) ref = (1735 + elevation * (-518.2 + elevation * (103.4 + elevation * (-12.79 + elevation * 0.711)))) / 3600;
      else ref = (-20.774 / te) / 3600;
    }
    var arg = Math.cos(90.833 * RAD) / (Math.cos(latR) * Math.cos(decR)) - Math.tan(latR) * Math.tan(decR);
    if (arg > 1) arg = 1;
    if (arg < -1) arg = -1;
    var haRise = DEG * Math.acos(arg);
    var noonUTC = 720 - eqTime - 4 * LON;
    return {
      altitude: elevation + ref,
      azimuth: azimuth,
      noonUTC: noonUTC,
      riseUTC: noonUTC - haRise * 4,
      setUTC: noonUTC + haRise * 4
    };
  }

  function clockDate() {
    var now = new Date();
    var today = partsOf(now);
    var dateText = preview.date || (today.year + "-" + String(today.month).padStart(2, "0") + "-" + String(today.day).padStart(2, "0"));
    var timeText = preview.time;
    if (!preview.time && !preview.date) return now;
    if (!timeText) timeText = String(today.hour).padStart(2, "0") + ":" + String(today.minute).padStart(2, "0");
    var bits = dateText.split("-");
    var hm = timeText.split(":");
    return zonedToUtc(parseInt(bits[0], 10), parseInt(bits[1], 10), parseInt(bits[2], 10), parseInt(hm[0], 10), parseInt(hm[1], 10) || 0);
  }

  function minutesToDate(anchor, utcMinutes) {
    var dayStart = Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), anchor.getUTCDate());
    return new Date(dayStart + utcMinutes * 60000);
  }

  function formatClock(date) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "numeric",
      minute: "2-digit"
    }).format(date);
  }

  function horizon() {
    var raw = getComputedStyle(root).getPropertyValue("--horizon");
    var n = parseFloat(raw);
    if (isNaN(n)) return 18;
    return n;
  }

  function naturalSize(img) {
    return {
      w: img.naturalWidth || parseInt(img.getAttribute("width"), 10) || 0,
      h: img.naturalHeight || parseInt(img.getAttribute("height"), 10) || 0
    };
  }

  function readPos(img) {
    var raw = getComputedStyle(img).objectPosition || "50% 50%";
    var bits = raw.trim().split(/\s+/);
    function pct(v) {
      if (!v) return 0.5;
      if (v.indexOf("%") !== -1) return parseFloat(v) / 100;
      if (v === "left" || v === "top") return 0;
      if (v === "right" || v === "bottom") return 1;
      return 0.5;
    }
    return { x: pct(bits[0]), y: bits.length > 1 ? pct(bits[1]) : pct(bits[0]) };
  }

  /* Where an image point lands in the scene, after object-fit: cover. */
  function mapPoint(img, xPct, yPct) {
    var size = naturalSize(img);
    var box = img.getBoundingClientRect();
    var scene = root.getBoundingClientRect();
    if (!size.w || !size.h || box.width < 2 || box.height < 2 || scene.width < 2) return null;
    var pos = readPos(img);
    var scale = Math.max(box.width / size.w, box.height / size.h);
    var rendW = size.w * scale;
    var rendH = size.h * scale;
    var offX = (box.width - rendW) * pos.x;
    var offY = (box.height - rendH) * pos.y;
    return {
      x: ((box.left - scene.left) + offX + (xPct / 100) * rendW) / scene.width * 100,
      y: ((box.top - scene.top) + offY + (yPct / 100) * rendH) / scene.height * 100,
      wScale: rendW / scene.width,
      hScale: rendH / scene.height
    };
  }

  function designedHorizon() {
    var mobile = window.matchMedia("(max-width: 720px)").matches;
    var name = mobile ? "--horizon-mobile" : "--horizon-desktop";
    var n = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    if (isNaN(n)) return 16;
    return n;
  }

  function roofLine(img, peak) {
    var pt = mapPoint(img, 50, peak);
    if (!pt) return null;
    return pt.y - 0.6;
  }

  /* Keep the painted sky above whichever roof is on screen. */
  function skyLine(look) {
    var designed = designedHorizon();
    var dayCap = roofLine(root.querySelector('[data-slot="day"]'), PEAKS.day);
    var nightCap = roofLine(root.querySelector('[data-slot="night"]'), PEAKS.night);
    var dayLine = dayCap == null ? designed : Math.min(designed, dayCap);
    var nightLine = nightCap == null ? dayLine : Math.min(designed, nightCap);
    if (dayLine < 3) dayLine = 3;
    if (nightLine < 3) nightLine = 3;
    return nightLine * look.night + dayLine * (1 - look.night);
  }

  function placeLights() {
    var img = root.querySelector('[data-slot="night"]');
    var spots = root.querySelectorAll(".hotspot");
    var i, spot, el, pt, x, y, w, h;
    if (!img) return;
    for (i = 0; i < LIGHTS.length; i++) {
      el = spots[i];
      spot = LIGHTS[i];
      if (!el) continue;
      pt = mapPoint(img, spot.x, spot.y);
      if (!pt) continue;
      x = pt.x;
      y = pt.y;
      w = spot.w * pt.wScale;
      h = spot.h * pt.hScale;
      el.style.left = x.toFixed(2) + "%";
      el.style.top = y.toFixed(2) + "%";
      el.style.width = w.toFixed(2) + "%";
      el.style.height = h.toFixed(2) + "%";
    }
  }

  function azimuthX(azimuth) {
    var t = (azimuth - 50) / 260;
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    return 4 + t * 92;
  }

  function altitudeY(alt, horizonPct) {
    var y = horizonPct - (alt / 68) * (horizonPct - 7);
    if (y < 2) y = 2;
    if (y > 96) y = 96;
    return y;
  }

  function blend(alt, rising) {
    var night = 1 - smoothstep(-8, -1.5, alt);
    var day = smoothstep(2, 6, alt);
    var dusk = 1 - night - day;
    if (dusk < 0) dusk = 0;
    var phase = "day";
    if (alt <= -6) phase = "night";
    else if (alt < 4) phase = rising ? "dawn" : "sunset";
    return {
      phase: phase,
      day: day,
      dusk: dusk,
      night: night,
      lights: 1 - smoothstep(1.2, 3.2, alt),
      stars: 1 - smoothstep(-7, 1, alt),
      sun: smoothstep(-1.2, 2.8, alt),
      moon: 1 - smoothstep(-4, 6, alt),
      cloud: 0.16 + 0.48 * day + 0.26 * dusk,
      warm: dusk * (rising ? 0.35 : 0.9),
      rose: dusk * (rising ? 0.8 : 0.28)
    };
  }

  function readParams() {
    var params = new URLSearchParams(window.location.search);
    preview.time = params.get("time") || "";
    preview.date = params.get("date") || "";
    debug = params.get("debug") === "1";
  }

  function paintStars() {
    var fields = root.querySelectorAll(".stars");
    var f, i, x, y, r, o, shadows;
    for (f = 0; f < fields.length; f++) {
      shadows = [];
      for (i = 0; i < 48; i++) {
        x = (hash(i + f * 80) * 100).toFixed(2);
        y = (hash(i + f * 80 + 17) * 100).toFixed(2);
        r = (hash(i + 3) * 1.15 + 0.35).toFixed(2);
        o = (0.35 + hash(i + f + 9) * 0.65).toFixed(2);
        shadows.push(x + "% " + y + "% 0 " + r + "px rgba(246,239,227," + o + ")");
      }
      fields[f].style.boxShadow = shadows.join(",");
    }
  }

  function paintLights() {
    var box = root.querySelector(".scene-lights");
    var i, spot, el, mark;
    box.innerHTML = "";
    for (i = 0; i < LIGHTS.length; i++) {
      spot = LIGHTS[i];
      el = document.createElement("div");
      el.className = "hotspot";
      el.style.left = spot.x + "%";
      el.style.top = spot.y + "%";
      el.style.width = spot.w + "%";
      el.style.height = spot.h + "%";
      if (debug) {
        mark = document.createElement("span");
        mark.className = "hotspot-name";
        mark.textContent = spot.name + " " + spot.x + "," + spot.y;
        el.appendChild(mark);
      }
      box.appendChild(el);
    }
  }

  function loadPhotos() {
    var urls = {
      day: PHOTOS.day,
      dusk: PHOTOS.dusk || PHOTOS.day,
      night: PHOTOS.night
    };
    if (!PHOTOS.dusk) root.classList.add("is-fake-dusk");
    var when = clockDate();
    var sky = solarAt(when);
    var p = partsOf(when);
    var noon = zonedToUtc(p.year, p.month, p.day, 12, 0);
    var look = blend(sky.altitude, when.getTime() < noon.getTime());
    var slot = "day";
    if (look.night >= look.day && look.night >= look.dusk) slot = "night";
    else if (look.dusk > look.day) slot = "dusk";
    var primary = root.querySelector('[data-slot="' + slot + '"]');
    primary.loading = "eager";
    primary.setAttribute("fetchpriority", "high");
    primary.src = urls[slot];
    var link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = urls[slot];
    document.head.appendChild(link);
    window.requestAnimationFrame(function () {
      window.setTimeout(function () {
        ["day", "dusk", "night"].forEach(function (name) {
          var img = root.querySelector('[data-slot="' + name + '"]');
          if (img === primary) return;
          img.loading = "lazy";
          img.src = urls[name];
        });
        var trees = root.querySelector('[data-slot="trees"]');
        if (trees && !trees.getAttribute("src")) {
          trees.loading = "lazy";
          trees.src = urls.day;
        }
      }, 120);
    });
  }

  function apply(instant) {
    var when = clockDate();
    var sky = solarAt(when);
    var p = partsOf(when);
    var noon = zonedToUtc(p.year, p.month, p.day, 12, 0);
    var noonSky = solarAt(noon);
    var rising = when.getTime() < noon.getTime();
    var look = blend(sky.altitude, rising);
    var line = skyLine(look);
    var sunX = azimuthX(sky.azimuth);
    var sunY = altitudeY(sky.altitude, line);
    var moonAz = (sky.azimuth + 180) % 360;
    var moonAlt = 16 + Math.max(0, Math.min(28, -sky.altitude * 0.7));
    var moonX = azimuthX(moonAz);
    var moonY = altitudeY(moonAlt, line);
    if (instant) root.classList.remove("is-live");
    root.style.setProperty("--horizon", line.toFixed(2) + "%");
    placeLights();
    root.querySelector(".layer-day").style.opacity = String(look.day);
    root.querySelector(".layer-dusk").style.opacity = String(look.dusk);
    root.querySelector(".layer-night").style.opacity = String(look.night);
    var trees = root.querySelector(".layer-trees");
    var treePhoto = root.querySelector(".tree-photo");
    if (trees) trees.style.opacity = String(Math.min(1, look.night * 0.92 + look.dusk * 0.45));
    if (treePhoto) {
      var bright = 0.55 + 0.2 * look.dusk;
      treePhoto.style.filter = "brightness(" + bright.toFixed(2) + ") saturate(0.4)";
    }
    root.querySelector(".wash-rose").style.opacity = String(look.rose);
    root.querySelector(".wash-amber").style.opacity = String(look.warm);
    root.querySelector(".star-wrap").style.opacity = String(look.stars);
    root.querySelector(".scene-lights").style.opacity = String(look.lights * look.night);
    var sun = root.querySelector(".sun");
    var moon = root.querySelector(".moon");
    sun.style.left = sunX.toFixed(2) + "%";
    sun.style.top = sunY.toFixed(2) + "%";
    sun.style.opacity = String(look.sun);
    moon.style.left = moonX.toFixed(2) + "%";
    moon.style.top = moonY.toFixed(2) + "%";
    moon.style.opacity = String(look.moon);
    var clouds = root.querySelectorAll(".cloud");
    var c;
    for (c = 0; c < clouds.length; c++) {
      clouds[c].style.opacity = String(look.cloud * (c === 1 ? 0.72 : 1));
      clouds[c].style.filter = "sepia(" + look.warm.toFixed(3) + ")";
    }
    var rise = minutesToDate(noon, noonSky.riseUTC);
    var set = minutesToDate(noon, noonSky.setUTC);
    last = {
      phase: look.phase,
      altitude: sky.altitude,
      azimuth: sky.azimuth,
      sunrise: formatClock(rise),
      sunset: formatClock(set),
      day: look.day,
      dusk: look.dusk,
      night: look.night,
      lights: look.lights,
      stars: look.stars,
      open: p.hour > 6 || (p.hour === 6 && p.minute >= 0) ? p.hour < 21 : false
    };
    if (p.hour < 6) last.open = false;
    var readout = root.querySelector(".debug-readout");
    if (readout) {
      readout.innerHTML = "";
      var text = document.createElement("p");
      text.textContent = "Phase " + look.phase + ". Sun altitude " + sky.altitude.toFixed(1) + "°. Sunrise " + last.sunrise + ". Sunset " + last.sunset + ".";
      readout.appendChild(text);
      if (debug) {
        var row = document.createElement("div");
        row.className = "debug-times";
        ["06:00", "12:00", "17:30", "22:00"].forEach(function (stamp) {
          var button = document.createElement("button");
          button.type = "button";
          button.textContent = stamp;
          button.addEventListener("click", function () {
            preview.time = stamp;
            var url = new URL(window.location.href);
            url.searchParams.set("time", stamp);
            window.history.replaceState(null, "", url.pathname + url.search);
            apply(false);
          });
          row.appendChild(button);
        });
        readout.appendChild(row);
      }
    }
    if (instant) {
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          root.classList.add("is-live");
        });
      });
    }
  }

  function start(mount) {
    root = mount;
    reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) root.classList.add("is-reduce");
    readParams();
    if (debug) root.classList.add("is-debug");
    var readout = root.querySelector(".debug-readout");
    if (debug && readout) readout.hidden = false;
    paintStars();
    paintLights();
    loadPhotos();
    apply(true);
    window.setInterval(function () { apply(false); }, 60000);
    window.addEventListener("resize", function () { apply(true); });
  }

  window.Scene = {
    start: start,
    state: function () { return last; },
    setTime: function (stamp) {
      preview.time = stamp;
      apply(false);
    }
  };
})();
