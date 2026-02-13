/**
 * SimpleImage.js
 * An image library with a simple API, well-suited for CS0/CS1-style courses.
 *
 * by Wade Fagen-Ulmschneider <http://wadefagen.com>
 * License: MIT
 *
 * Modified by XAXA @ Roblox.
 */
(function () {
  "use strict";

  function SimpleImage(canvas, readOnly = false) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.readOnly = readOnly;
    this.width = canvas.width;
    this.height = canvas.height;
    this.imageData = this.context.getImageData(0, 0, this.width, this.height);
    this.data = this.imageData.data;
  }

  SimpleImage.prototype = {
    render: function () {
      this.context.putImageData(this.imageData, 0, 0);
    },

    _getStartIndex: function (x, y) {
      if (Math.floor(x) !== x) {
        console.warn("Non-integer value for x given; using Math.floor(x).");
      }
      if (Math.floor(y) !== y) {
        console.warn("Non-integer value for y given; using Math.floor(y).");
      }
      return (Math.floor(y) * this.width + Math.floor(x)) * 4;
    },

    getRawData: function () {
      return this.data;
    },

    getRGB: function (x, y) {
      var i = this._getStartIndex(x, y);
      return {
        r: this.data[i],
        g: this.data[i + 1],
        b: this.data[i + 2],
        a: this.data[i + 3],
      };
    },

    setRGB: function (x, y, pixel) {
      if (this.readOnly) {
        throw "A call to set a pixel in a SimpleImage was made to a read-only SimpleImage.";
      }
      if (!("r" in pixel && "g" in pixel && "b" in pixel)) {
        throw "A call to SimpleImage#setRGB was made with a pixel that did not have an r, g, and b value.";
      }
      if (!("a" in pixel)) {
        pixel.a = 255;
      }
      var i = this._getStartIndex(x, y);
      this.data[i] = pixel.r;
      this.data[i + 1] = pixel.g;
      this.data[i + 2] = pixel.b;
      this.data[i + 3] = pixel.a;
    },

    getHSL: function (x, y) {
      var rgb = this.getRGB(x, y);
      var r = bound01(rgb.r, 255),
        g = bound01(rgb.g, 255),
        b = bound01(rgb.b, 255),
        a = bound01(rgb.a, 255);

      var max = Math.max(r, g, b),
        min = Math.min(r, g, b);
      var h,
        s,
        l = (max + min) / 2;

      if (max == min) {
        h = s = 0;
      } else {
        var d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
          case r:
            h = (g - b) / d + (g < b ? 6 : 0);
            break;
          case g:
            h = (b - r) / d + 2;
            break;
          case b:
            h = (r - g) / d + 4;
            break;
        }
        h /= 6;
      }

      return { h: h * 360, s: s, l: l, a: a };
    },

    setHSL: function (x, y, pixel) {
      var h = bound01(pixel.h, 360),
        s = bound01(pixel.s, 1),
        l = bound01(pixel.l, 1),
        a = 1;

      if ("a" in pixel) {
        a = bound01(pixel.a, 1);
      }

      function hue2rgb(p, q, t) {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      }

      var r, g, b;
      if (s === 0) {
        r = g = b = l;
      } else {
        var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        var p = 2 * l - q;
        r = hue2rgb(p, q, h + 1 / 3);
        g = hue2rgb(p, q, h);
        b = hue2rgb(p, q, h - 1 / 3);
      }

      return this.setRGB(x, y, {
        r: r * 255,
        g: g * 255,
        b: b * 255,
        a: a * 255,
      });
    },
  };

  function bound01(n, max) {
    if (isOnePointZero(n)) {
      n = "100%";
    }
    var processPercent = isPercentage(n);
    n = Math.min(max, Math.max(0, parseFloat(n)));
    if (processPercent) {
      n = parseInt(n * max, 10) / 100;
    }
    if (Math.abs(n - max) < 0.000001) {
      return 1;
    }
    return (n % max) / parseFloat(max);
  }

  function isOnePointZero(n) {
    return (
      typeof n == "string" && n.indexOf(".") != -1 && parseFloat(n) === 1
    );
  }

  function isPercentage(n) {
    return typeof n === "string" && n.indexOf("%") != -1;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = SimpleImage;
  } else if (typeof define === "function" && define.amd) {
    define(function () {
      return SimpleImage;
    });
  } else {
    window.SimpleImage = SimpleImage;
  }
})();

/**
 * PNG encoder from https://github.com/wheany/js-png-encoder
 */
(function (globalObj) {
  "use strict";

  var DEFLATE_METHOD = String.fromCharCode(0x78, 0x01),
    CRC_TABLE = [],
    SIGNATURE = String.fromCharCode(137, 80, 78, 71, 13, 10, 26, 10),
    NO_FILTER = String.fromCharCode(0),
    make_crc_table = function () {
      var n, c, k;
      for (n = 0; n < 256; n++) {
        c = n;
        for (var k = 0; k < 8; k++) {
          if (c & 1) {
            c = 0xedb88320 ^ (c >>> 1);
          } else {
            c = c >>> 1;
          }
        }
        CRC_TABLE[n] = c;
      }
    },
    inflateStore = function (data) {
      var MAX_STORE_LENGTH = 65535,
        storeBuffer = "",
        i,
        remaining,
        blockType;
      for (i = 0; i < data.length; i += MAX_STORE_LENGTH) {
        remaining = data.length - i;
        blockType = "";
        if (remaining <= MAX_STORE_LENGTH) {
          blockType = String.fromCharCode(0x01);
        } else {
          remaining = MAX_STORE_LENGTH;
          blockType = String.fromCharCode(0x00);
        }
        storeBuffer +=
          blockType +
          String.fromCharCode(remaining & 0xff, (remaining & 0xff00) >>> 8);
        storeBuffer += String.fromCharCode(
          ~remaining & 0xff,
          (~remaining & 0xff00) >>> 8,
        );
        storeBuffer += data.substring(i, i + remaining);
      }
      return storeBuffer;
    },
    adler32 = function (data) {
      var MOD_ADLER = 65521,
        a = 1,
        b = 0,
        i;
      for (i = 0; i < data.length; i++) {
        a = (a + data.charCodeAt(i)) % MOD_ADLER;
        b = (b + a) % MOD_ADLER;
      }
      return (b << 16) | a;
    },
    update_crc = function (crc, buf) {
      var c = crc,
        n,
        b;
      for (n = 0; n < buf.length; n++) {
        b = buf.charCodeAt(n);
        c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
      }
      return c;
    },
    crc = function crc(buf) {
      return update_crc(0xffffffff, buf) ^ 0xffffffff;
    },
    dwordAsString = function (dword) {
      return String.fromCharCode(
        (dword & 0xff000000) >>> 24,
        (dword & 0x00ff0000) >>> 16,
        (dword & 0x0000ff00) >>> 8,
        dword & 0x000000ff,
      );
    },
    createChunk = function (length, type, data) {
      var CRC = crc(type + data);
      return dwordAsString(length) + type + data + dwordAsString(CRC);
    },
    IEND,
    createIHDR = function (width, height) {
      var IHDRdata;
      IHDRdata = dwordAsString(width);
      IHDRdata += dwordAsString(height);
      IHDRdata += String.fromCharCode(8);
      IHDRdata += String.fromCharCode(6);
      IHDRdata += String.fromCharCode(0);
      IHDRdata += String.fromCharCode(0);
      IHDRdata += String.fromCharCode(0);
      return createChunk(13, "IHDR", IHDRdata);
    },
    png = function (width, height, rgba) {
      var IHDR = createIHDR(width, height),
        IDAT,
        scanlines = "",
        scanline,
        y,
        x,
        compressedScanlines;
      for (var y = 0; y < rgba.length; y += width * 4) {
        scanline = NO_FILTER;
        if (Array.isArray(rgba)) {
          for (var x = 0; x < width * 4; x++) {
            scanline += String.fromCharCode(rgba[y + x] & 0xff);
          }
        } else {
          scanline += rgba.substr(y, width * 4);
        }
        scanlines += scanline;
      }
      compressedScanlines =
        DEFLATE_METHOD +
        inflateStore(scanlines) +
        dwordAsString(adler32(scanlines));
      IDAT = createChunk(
        compressedScanlines.length,
        "IDAT",
        compressedScanlines,
      );
      return SIGNATURE + IHDR + IDAT + IEND;
    };

  make_crc_table();
  IEND = createChunk(0, "IEND", "");
  globalObj.generatePng = png;
})(this);
