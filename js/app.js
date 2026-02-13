/* ── Helpers ── */

function rawImageDataToString(dat) {
  var s = "";
  for (var i = 0; i < dat.length; i++) {
    s += String.fromCharCode(dat[i]);
  }
  return s;
}

function create2DArray(height, width, init) {
  var arr = [];
  for (var y = 0; y < height; y++) {
    arr[y] = [];
    var row = arr[y];
    for (var x = 0; x < width; x++) {
      row[x] = init;
    }
  }
  return arr;
}

/**
 * Uses the algorithm from https://github.com/urraka/alpha-bleeding
 */
function bleedAlpha(canvas) {
  var simg = new SimpleImage(canvas);
  var width = canvas.width;
  var height = canvas.height;

  var opaque = create2DArray(height, width, 0);
  var loose = create2DArray(height, width, false);
  var pending = [];
  var pendingNext = [];
  var offsets = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ];

  for (var y = 0; y < height; y++) {
    for (var x = 0; x < width; x++) {
      var pixel = simg.getRGB(x, y);
      if (pixel.a == 0) {
        var isLoose = true;
        for (var k = 0; k < 8; k++) {
          var s = offsets[k][0];
          var t = offsets[k][1];
          var nX = x + s;
          var nY = y + t;
          if (nX >= 0 && nX < width && nY >= 0 && nY < height) {
            var neighbor_alpha = simg.getRGB(nX, nY).a;
            if (neighbor_alpha != 0) {
              isLoose = false;
              break;
            }
          }
        }
        if (!isLoose) {
          pending.push({ x: x, y: y });
        } else {
          loose[y][x] = true;
        }
      } else {
        opaque[y][x] = -1;
      }
    }
  }

  while (pending.length > 0) {
    pendingNext = [];
    for (var p = 0; p < pending.length; p++) {
      var coord = pending[p];
      var x = coord.x;
      var y = coord.y;
      var r = 0;
      var g = 0;
      var b = 0;
      var count = 0;

      for (var k = 0; k < 8; k++) {
        var s = offsets[k][0];
        var t = offsets[k][1];
        var nX = x + s;
        var nY = y + t;
        if (nX >= 0 && nX < width && nY >= 0 && nY < height) {
          if (opaque[nY][nX] & 1) {
            var neighbor = simg.getRGB(nX, nY);
            r += neighbor.r;
            g += neighbor.g;
            b += neighbor.b;
            count++;
          }
        }
      }

      if (count > 0) {
        simg.setRGB(x, y, {
          r: r / count,
          g: g / count,
          b: b / count,
          a: 0,
        });
        opaque[y][x] = 0xfe;
        for (var k = 0; k < 8; k++) {
          var s = offsets[k][0];
          var t = offsets[k][1];
          var nX = x + s;
          var nY = y + t;
          if (nX >= 0 && nX < width && nY >= 0 && nY < height) {
            if (loose[nY][nX]) {
              pendingNext.push({ x: nX, y: nY });
              loose[nY][nX] = false;
            }
          }
        }
      } else {
        pendingNext.push({ x: x, y: y });
      }
    }

    if (pendingNext.length > 0) {
      for (var p = 0; p < pending.length; p++) {
        var coord = pending[p];
        opaque[coord.y][coord.x] >>= 1;
      }
    }
    pending = pendingNext;
  }

  var dat = simg.getRawData();
  var datBase64 = btoa(
    generatePng(width, height, rawImageDataToString(dat)),
  );
  return datBase64;
}

/* ── App logic ── */

var processedResults = [];

function processFile(file) {
  return new Promise(function (resolve) {
    var img = new Image();
    var reader = new FileReader();

    reader.onloadend = function () {
      img.src = reader.result;
      img.onload = function () {
        var input = document.createElement("canvas");
        var inputCtx = input.getContext("2d");
        var width = img.width;
        var height = img.height;
        input.width = width;
        input.height = height;
        inputCtx.drawImage(img, 0, 0, width, height);
        var resultBase64 = bleedAlpha(input);
        resolve({ name: file.name, data: resultBase64 });
      };
    };

    reader.readAsDataURL(file);
  });
}

function createResultCard(result, index) {
  var card = document.createElement("div");
  card.className = "result-card";
  card.style.animationDelay = index * 40 + "ms";

  var preview = document.createElement("div");
  preview.className = "card-preview";

  var imgEl = document.createElement("img");
  imgEl.src = "data:image/png;base64," + result.data;
  imgEl.alt = result.name;
  preview.appendChild(imgEl);

  var body = document.createElement("div");
  body.className = "card-body";

  var name = document.createElement("div");
  name.className = "card-name";
  name.textContent = result.name;
  name.title = result.name;

  var dl = document.createElement("a");
  dl.className = "card-download";
  dl.href = imgEl.src;
  dl.download = result.name;
  dl.innerHTML =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download';

  body.appendChild(name);
  body.appendChild(dl);
  card.appendChild(preview);
  card.appendChild(body);

  return card;
}

async function onUpload() {
  var files = document.getElementById("fileUpload").files;
  if (files.length === 0) return;

  processedResults = [];

  var resultsContainer = document.getElementById("results");
  resultsContainer.innerHTML = "";

  var statusEl = document.getElementById("status");
  var progressTrack = document.getElementById("progressTrack");
  var progressFill = document.getElementById("progressFill");
  var actionsBar = document.getElementById("actionsBar");

  actionsBar.style.display = "none";
  progressTrack.classList.add("active");
  progressFill.style.width = "0%";
  statusEl.className = "status-bar";
  statusEl.textContent = "Processing 0 of " + files.length + "...";

  for (var i = 0; i < files.length; i++) {
    var result = await processFile(files[i]);
    processedResults.push(result);

    var pct = Math.round(((i + 1) / files.length) * 100);
    progressFill.style.width = pct + "%";
    statusEl.textContent =
      "Processing " + (i + 1) + " of " + files.length + "...";

    var card = createResultCard(result, i);
    resultsContainer.appendChild(card);
  }

  statusEl.textContent =
    "Done! Processed " +
    files.length +
    " image" +
    (files.length !== 1 ? "s" : "") +
    ".";
  statusEl.className = "status-bar done";

  if (processedResults.length > 1) {
    actionsBar.style.display = "flex";
  }

  setTimeout(function () {
    progressTrack.classList.remove("active");
  }, 600);
}

function downloadAll() {
  for (var i = 0; i < processedResults.length; i++) {
    var r = processedResults[i];
    var a = document.createElement("a");
    a.href = "data:image/png;base64," + r.data;
    a.download = r.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

/* Drag & drop */
document.addEventListener("DOMContentLoaded", function () {
  var zone = document.getElementById("uploadZone");

  zone.addEventListener("dragover", function (e) {
    e.preventDefault();
    zone.classList.add("drag-over");
  });

  zone.addEventListener("dragleave", function () {
    zone.classList.remove("drag-over");
  });

  zone.addEventListener("drop", function (e) {
    e.preventDefault();
    zone.classList.remove("drag-over");
    var input = document.getElementById("fileUpload");
    input.files = e.dataTransfer.files;
    onUpload();
  });
});
