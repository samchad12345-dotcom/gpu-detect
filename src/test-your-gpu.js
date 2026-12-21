/* GPU Detect: browser GPU detection (standalone, MIT License, Copyright (c) 2026 RentGPUcom).
   GPU detection runs only in your browser. Detected hardware details are never sent or stored.
   Extracted from https://rentgpucom.com/test-your-gpu */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* ---------- WebGL ---------- */
  function readWebGL() {
    var out = { supported: false };
    var canvas = document.createElement('canvas');
    var gl = null, is2 = false;
    try { gl = canvas.getContext('webgl2'); is2 = !!gl; } catch (e) {}
    if (!gl) { try { gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl'); } catch (e) {} }
    if (!gl) return out;
    out.supported = true;
    out.webgl2 = is2;
    function p(name) { try { var v = gl.getParameter(gl[name]); return v == null ? '' : v; } catch (e) { return ''; } }
    out.version = p('VERSION');
    out.shading = p('SHADING_LANGUAGE_VERSION');
    out.vendor = p('VENDOR');
    out.renderer = p('RENDERER');
    try {
      var dbg = gl.getExtension('WEBGL_debug_renderer_info');
      out.debugExt = !!dbg;
      if (dbg) {
        out.unmaskedVendor = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '';
        out.unmaskedRenderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '';
      }
    } catch (e) { out.debugExt = false; }
    out.maxTextureSize = p('MAX_TEXTURE_SIZE');
    var vp = p('MAX_VIEWPORT_DIMS');
    out.maxViewport = vp && vp.length === 2 ? vp[0] + ' x ' + vp[1] : '';
    out.maxRenderbuffer = p('MAX_RENDERBUFFER_SIZE');
    out.maxVertexAttribs = p('MAX_VERTEX_ATTRIBS');
    out.maxVaryingVectors = p('MAX_VARYING_VECTORS');
    out.maxCombinedTexUnits = p('MAX_COMBINED_TEXTURE_IMAGE_UNITS');
    try { var ca = gl.getContextAttributes(); out.antialias = ca ? (ca.antialias ? 'On' : 'Off') : ''; } catch (e) {}
    try {
      var aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      if (aniso) out.maxAnisotropy = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
    } catch (e) {}
    try { out.extensions = (gl.getSupportedExtensions() || []).length; } catch (e) {}
    out.canvas = canvas;
    out.gl = gl;
    return out;
  }

  /* ---------- WebGPU ---------- */
  function readWebGPU() {
    if (!navigator.gpu || !navigator.gpu.requestAdapter) return Promise.resolve({ supported: false });
    var timeout = new Promise(function (res) { setTimeout(function () { res({ supported: true, adapter: null, timedOut: true }); }, 4000); });
    var req = navigator.gpu.requestAdapter().then(function (adapter) {
      if (!adapter) return { supported: true, adapter: null };
      var out = { supported: true, adapter: adapter };
      var info = adapter.info;
      var infoPromise = info ? Promise.resolve(info) : (adapter.requestAdapterInfo ? adapter.requestAdapterInfo() : Promise.resolve(null));
      return infoPromise.then(function (i) {
        out.info = i ? { vendor: i.vendor || '', architecture: i.architecture || '', device: i.device || '', description: i.description || '' } : null;
        out.features = [];
        try { adapter.features.forEach(function (f) { out.features.push(f); }); } catch (e) {}
        out.features.sort();
        out.limits = {};
        try {
          ['maxTextureDimension2D', 'maxBufferSize', 'maxStorageBufferBindingSize', 'maxComputeWorkgroupSizeX', 'maxComputeInvocationsPerWorkgroup'].forEach(function (k) {
            if (adapter.limits && adapter.limits[k] != null) out.limits[k] = adapter.limits[k];
          });
        } catch (e) {}
        try { out.isFallbackAdapter = !!(info && info.isFallbackAdapter) || !!adapter.isFallbackAdapter; } catch (e) {}
        return out;
      });
    }).catch(function () { return { supported: true, adapter: null, error: true }; });
    return Promise.race([req, timeout]);
  }

  /* ---------- Name parsing ---------- */
  var GENERIC = /^(webkit webgl|mozilla|apple gpu|google swiftshader|swiftshader|microsoft basic render driver|llvmpipe.*|software rasterizer|mali|adreno.*|powervr.*)?$/i;

  function cleanName(raw) {
    var s = String(raw || '');
    var m = s.match(/^ANGLE \((.*)\)$/);
    if (m) {
      var inner = m[1];
      // "NVIDIA, NVIDIA GeForce RTX 5070 (0x00002F04) Direct3D11 vs_5_0 ps_5_0, D3D11"
      var parts = inner.split(', ');
      if (parts.length >= 2) {
        var dev = parts[1];
        dev = dev.replace(/^ANGLE\s+Metal\s+Renderer:\s*/i, '');
        dev = dev.replace(/\s*\(0x[0-9A-Fa-f]+\)/g, '');
        dev = dev.replace(/\s+(Direct3D\d+.*|OpenGL.*|Vulkan.*|Metal(?:\s+\d.*)?)$/i, '');
        dev = dev.replace(/\s*\((?:radeonsi|iris|llvmpipe|nouveau|0x).*$/i, '');
        s = dev;
      } else {
        s = inner;
      }
    }
    s = s.replace(/^ANGLE\s+Metal\s+Renderer:\s*/i, '');
    s = s.replace(/\s*\(0x[0-9A-Fa-f]+\)/g, '');
    s = s.replace(/\/PCIe\/SSE2|\/SSE2/g, '');
    s = s.replace(/\(R\)|\(TM\)|\(tm\)|\(r\)/g, '');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  function parseModel(name) {
    var s = String(name || '');
    var laptop = /laptop|mobile/i.test(s);
    var m;
    if ((m = s.match(/\b(RTX|GTX)\s*(\d{3,4})\s*(Ti)?\s*(SUPER)?\b/i))) {
      var suffix = (m[3] ? ' Ti' : '') + (m[4] ? ' SUPER' : '');
      return { family: 'nvidia', maker: 'NVIDIA', chip: 'GeForce ' + m[1].toUpperCase() + ' ' + m[2] + suffix, key: (m[1] + ' ' + m[2] + suffix).toLowerCase(), laptop: laptop, discrete: true };
    }
    if ((m = s.match(/\bRTX\s+(A\d{3,4}|PRO\s+\d{3,4}|\d{3,4}\s+Ada)\b/i))) {
      return { family: 'nvidia', maker: 'NVIDIA', chip: 'NVIDIA RTX ' + m[1].replace(/\s+/g, ' '), key: '', laptop: laptop, discrete: true, workstation: true };
    }
    if ((m = s.match(/\b(GT|GTS)\s*(\d{3,4})\b/i))) {
      return { family: 'nvidia', maker: 'NVIDIA', chip: 'GeForce ' + m[1].toUpperCase() + ' ' + m[2], key: '', laptop: laptop, discrete: true };
    }
    if ((m = s.match(/\bAdreno\s*(?:\(TM\)\s*)?(\d{3,4})\b/i))) {
      return { family: 'qualcomm', maker: 'Qualcomm', chip: 'Adreno ' + m[1], key: '', laptop: false, discrete: false, integrated: true, mobile: true };
    }
    if ((m = s.match(/\bMali[- ]([A-Z]?\d{2,4})\b/i))) {
      return { family: 'arm', maker: 'ARM', chip: 'Mali-' + m[1].toUpperCase(), key: '', laptop: false, discrete: false, integrated: true, mobile: true };
    }
    if ((m = s.match(/\bQuadro\s+([A-Z]?\d{3,4})\b/i))) {
      return { family: 'nvidia', maker: 'NVIDIA', chip: 'NVIDIA Quadro ' + m[1].toUpperCase(), key: '', laptop: laptop, discrete: true, workstation: true };
    }
    if ((m = s.match(/\bRX\s*(\d{3,4})\s*(XTX|XT|GRE)?\b/i))) {
      var sfx = m[2] ? ' ' + m[2].toUpperCase() : '';
      return { family: 'amd', maker: 'AMD', chip: 'Radeon RX ' + m[1] + sfx, key: ('rx ' + m[1] + sfx).toLowerCase(), laptop: laptop, discrete: true };
    }
    if ((m = s.match(/\bArc\s*(?:Graphics\s*)?([AB]\d{3})\b/i))) {
      return { family: 'intel', maker: 'Intel', chip: 'Intel Arc ' + m[1].toUpperCase(), key: ('arc ' + m[1]).toLowerCase(), laptop: laptop, discrete: true };
    }
    if (/\bApple\s+M\d/i.test(s)) {
      var a = s.match(/\bApple\s+(M\d+(?:\s+(?:Pro|Max|Ultra))?)/i);
      return { family: 'apple', maker: 'Apple', chip: 'Apple ' + a[1] + ' GPU', key: '', laptop: false, discrete: false, integrated: true };
    }
    if (/\bIntel\b/i.test(s) && /(UHD|Iris|HD Graphics|Intel Graphics|Arc Graphics)/i.test(s)) {
      return { family: 'intel', maker: 'Intel', chip: cleanName(s).replace(/^(Intel\s+)?/i, 'Intel '), key: '', laptop: false, discrete: false, integrated: true };
    }
    if (/\b(AMD|ATI)\b/i.test(s) && /Radeon/i.test(s) && !/\bRX\b/i.test(s)) {
      return { family: 'amd', maker: 'AMD', chip: cleanName(s), key: '', laptop: false, discrete: false, integrated: true };
    }
    return null;
  }

  function isSoftware(s) { return /swiftshader|llvmpipe|software|basic render/i.test(String(s || '')); }

  /* ---------- Rendering ---------- */
  var state = { detected: null, chosen: null, webgl: null, webgpu: null };

  function row(dl, label, value, note) {
    if (value === '' || value == null) return;
    var dt = el('dt', null, label);
    var dd = el('dd');
    dd.appendChild(el('span', 'tyg-val', String(value)));
    if (note) dd.appendChild(el('span', 'tyg-note', note));
    dl.appendChild(dt); dl.appendChild(dd);
  }

  function renderReported(w, g) {
    var dl = $('tyg-reported');
    dl.textContent = '';
    if (!w.supported) {
      row(dl, 'WebGL', 'Not available in this browser');
    } else {
      row(dl, 'Renderer name (unmasked)', w.unmaskedRenderer || (w.debugExt ? 'Not reported' : 'Not available: this browser does not expose it'));
      row(dl, 'Graphics vendor (unmasked)', w.unmaskedVendor || (w.debugExt ? 'Not reported' : 'Not available'));
      row(dl, 'Renderer name (general)', w.renderer);
      row(dl, 'Graphics vendor (general)', w.vendor);
      row(dl, 'WebGL version', w.version);
      row(dl, 'Shading language', w.shading);
      row(dl, 'Largest texture size', w.maxTextureSize ? Number(w.maxTextureSize).toLocaleString('en-US') + ' x ' + Number(w.maxTextureSize).toLocaleString('en-US') + ' pixels' : '');
      row(dl, 'Largest viewport', w.maxViewport ? w.maxViewport + ' pixels' : '');
      row(dl, 'Largest render buffer', w.maxRenderbuffer ? Number(w.maxRenderbuffer).toLocaleString('en-US') + ' pixels' : '');
      row(dl, 'Vertex attributes (max)', w.maxVertexAttribs);
      row(dl, 'Texture units (max combined)', w.maxCombinedTexUnits);
      row(dl, 'Anisotropic filtering (max)', w.maxAnisotropy ? w.maxAnisotropy + 'x' : '');
      row(dl, 'Anti-aliasing', w.antialias);
      row(dl, 'WebGL extensions supported', w.extensions);
    }
    var wl = $('tyg-webgpu');
    wl.textContent = '';
    if (!g.supported) {
      row(wl, 'WebGPU', 'Not available in this browser');
    } else if (!g.adapter) {
      row(wl, 'WebGPU', g.timedOut ? 'No response from the browser' : 'Supported, but no graphics adapter was returned');
    } else {
      var i = g.info || {};
      row(wl, 'Vendor', i.vendor || 'Not reported');
      row(wl, 'Architecture', i.architecture || 'Not reported');
      row(wl, 'Device', i.device || 'Not reported');
      row(wl, 'Description', i.description || 'Not reported');
      if (g.isFallbackAdapter) row(wl, 'Adapter type', 'Fallback adapter (often software rendering)');
      var lim = g.limits || {};
      if (lim.maxTextureDimension2D) row(wl, 'Largest 2D texture', Number(lim.maxTextureDimension2D).toLocaleString('en-US') + ' pixels');
      if (lim.maxBufferSize) row(wl, 'Largest buffer', (Number(lim.maxBufferSize) / 1048576).toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' MB');
      if (lim.maxComputeInvocationsPerWorkgroup) row(wl, 'Compute invocations per workgroup (max)', lim.maxComputeInvocationsPerWorkgroup);
      row(wl, 'WebGPU features', g.features && g.features.length ? g.features.length + '' : '0');
      var fl = $('tyg-features');
      fl.textContent = '';
      (g.features || []).forEach(function (f) { fl.appendChild(el('li', null, f)); });
      $('tyg-features-wrap').hidden = !(g.features && g.features.length);
    }
    if (!g.adapter) $('tyg-features-wrap').hidden = true;
  }

  var TYG_TIER_MAP = [
    { rx: /RTX\s*5090/i, vramGb: 32, vram: '32 GB GDDR7', tier: 'Flagship AI & 4K Rendering' },
    { rx: /RTX\s*5080/i, vramGb: 16, vram: '16 GB GDDR7', tier: 'High-End Gaming & Diffusion' },
    { rx: /RTX\s*5070\s*Ti/i, vramGb: 16, vram: '16 GB GDDR7', tier: 'Upper-Mid AI & 1440p/4K' },
    { rx: /RTX\s*5070/i, vramGb: 12, vram: '12 GB GDDR7', tier: 'Mid-High Gaming & Image Gen' },
    { rx: /RTX\s*4090/i, vramGb: 24, vram: '24 GB GDDR6X', tier: 'Flagship Consumer AI & Video Gen' },
    { rx: /RTX\s*4080/i, vramGb: 16, vram: '16 GB GDDR6X', tier: 'High-End 4K & 7B–14B LLMs' },
    { rx: /RTX\s*4070/i, vramGb: 12, vram: '12 GB GDDR6X', tier: '1440p Gaming & SDXL Image Gen' },
    { rx: /RTX\s*4060/i, vramGb: 8, vram: '8–16 GB GDDR6', tier: 'Entry AI & 1080p Gaming' },
    { rx: /RTX\s*3090/i, vramGb: 24, vram: '24 GB GDDR6X', tier: 'Budget 24 GB AI & Fine-Tuning' },
    { rx: /RTX\s*3080/i, vramGb: 10, vram: '10–12 GB GDDR6X', tier: '1440p Gaming & Light Diffusion' },
    { rx: /RTX\s*3070|RTX\s*3060/i, vramGb: 8, vram: '8–12 GB GDDR6', tier: 'Everyday Gaming & Starter AI' },
    { rx: /B200/i, vramGb: 180, vram: '180 GB HBM3e', tier: 'Frontier AI Training & Inference' },
    { rx: /H200/i, vramGb: 141, vram: '141 GB HBM3e', tier: 'Frontier LLM Training & Inference' },
    { rx: /H100/i, vramGb: 80, vram: '80 GB HBM3', tier: 'Datacenter AI Training & Serving' },
    { rx: /A100/i, vramGb: 80, vram: '80 GB HBM2e', tier: 'Datacenter Fine-Tuning & Research' },
    { rx: /PRO\s*6000/i, vramGb: 96, vram: '96 GB GDDR7', tier: 'Workstation & Datacenter Blackwell AI' },
    { rx: /L40S|RTX\s*6000/i, vramGb: 48, vram: '48 GB GDDR6', tier: 'Workstation AI & 3D Rendering' },
    { rx: /RX\s*9070|RX\s*7900/i, vramGb: 16, vram: '16–24 GB GDDR6', tier: 'High-End Raster & ROCm Workloads' },
    { rx: /RX\s*7800|RX\s*7700|RX\s*7600|RX\s*6\d00/i, vramGb: 8, vram: '8–16 GB GDDR6', tier: 'Mid-Range Gaming & Local Compute' }
  ];
  function aiReadinessRow(title, req, vramGb, minOk, minTight) {
    var cls = 'is-unknown', badge = 'VRAM unconfirmed', note = 'Browser cannot verify exact VRAM';
    if (vramGb != null) {
      if (vramGb >= minOk) { cls = 'is-ready'; badge = 'Ready'; note = 'Fits comfortably in ' + vramGb + ' GB VRAM'; }
      else if (vramGb >= minTight) { cls = 'is-tight'; badge = 'Tight / Quantized'; note = 'Runs with 4-bit quantization or CPU offload'; }
      else { cls = 'is-cloud'; badge = 'Needs cloud / upgrade'; note = 'Exceeds ' + vramGb + ' GB typical VRAM'; }
    }
    return '<div class="tyg-ai-row ' + cls + '"><div class="tyg-ai-name"><strong>' + title + '</strong><span>' + req + '</span></div><div class="tyg-ai-status"><span class="tyg-ai-badge">' + badge + '</span><small>' + note + '</small></div></div>';
  }
  function renderFunnelCard(label) {
    var host = $('tyg-funnel-card');
    if (!host) return;
    var name = String(label || '').trim();
    if (!name) { host.hidden = true; return; }
    var info = null;
    for (var i = 0; i < TYG_TIER_MAP.length; i++) { if (TYG_TIER_MAP[i].rx.test(name)) { info = TYG_TIER_MAP[i]; break; } }
    if (!info) { info = { vramGb: null, vram: 'Unconfirmed from browser (integrated or unmapped GPU)', tier: 'Everyday Display & Light Compute' }; }
    var aiNote = info.vramGb == null ? 'VRAM could not be confirmed from the browser alone. Check your exact specs below.' : 'Estimated from typical ' + info.vram + ' on this model (4-bit quantization for Llama 3; FP8/FP16 for Flux.1). Browsers do not report VRAM, so check your exact specs below.';
    host.hidden = false;
    host.textContent = '';
    var top = el('div', 'tyg-funnel-top');
    top.appendChild(el('strong', null, name + ' \u00b7 Local AI check'));
    top.appendChild(el('span', 'tyg-funnel-tier', info.tier));
    host.appendChild(top);
    var specs = el('p', 'tyg-funnel-specs');
    specs.appendChild(el('strong', null, 'Typical VRAM: '));
    specs.appendChild(document.createTextNode(info.vram));
    host.appendChild(specs);
    var box = el('div', 'tyg-ai-box'); box.id = 'tyg-ai-readiness';
    var head = el('div', 'tyg-ai-head');
    head.appendChild(el('h4', null, 'Can my GPU run Llama 3 / Flux?'));
    head.appendChild(el('span', null, 'Local AI VRAM check'));
    box.appendChild(head);
    var grid = el('div', 'tyg-ai-grid');
    grid.innerHTML =
      aiReadinessRow('Llama 3 8B', '~6\u20138 GB VRAM (4-bit)', info.vramGb, 8, 6) +
      aiReadinessRow('Flux.1', '~12\u201324 GB VRAM', info.vramGb, 24, 12) +
      aiReadinessRow('Llama 3 70B', '~40\u201348 GB VRAM (4-bit)', info.vramGb, 48, 40);
    box.appendChild(grid);
    box.appendChild(el('p', 'tyg-ai-note', aiNote));
    var actions = el('div', 'tyg-ai-actions');
    var link = el('a', 'button button-primary', 'Compare cloud GPU rental prices');
    link.href = 'https://rentgpucom.com/#compare';
    link.rel = 'noopener';
    actions.appendChild(link);
    box.appendChild(actions);
    host.appendChild(box);
  }
  function showResult(parsed, rawName, kind, reason) {
    var statusEl = $('tyg-status');
    var model = $('tyg-model');
    var maker = $('tyg-maker');
    var sub = $('tyg-sub');
    var card = $('tyg-result');
    card.setAttribute('data-state', kind);
    if (kind === 'detected') {
      statusEl.textContent = 'Detected from your browser';
      model.textContent = parsed.chip + (parsed.laptop ? ' Laptop GPU' : '');
      maker.textContent = parsed.maker;
      var bits = [];
      bits.push('Reported by your browser as: ' + rawName);
      if (parsed.mobile) bits.push('This is the graphics processor in a phone, tablet, or similar device.');
      else if (parsed.integrated) bits.push('This looks like graphics built into the processor, not a separate graphics card.');
      if (parsed.workstation) bits.push('This looks like a workstation graphics card.');
      if (parsed.discrete) bits.push('Memory size and the exact card brand are not reported by the browser.');
      sub.textContent = bits.join(' ');
      $('tyg-fallback').hidden = true;
      $('tyg-choose-link').hidden = false;
    } else {
      statusEl.textContent = 'Not identified';
      model.textContent = 'We could not identify your graphics card';
      maker.textContent = '';
      sub.textContent = reason;
      $('tyg-fallback').hidden = false;
      $('tyg-choose-link').hidden = true;
    }
    renderFunnelCard(kind === 'detected' && parsed ? parsed.chip : '');
  }

  function detect() {
    var w = readWebGL();
    state.webgl = w;
    return readWebGPU().then(function (g) {
      state.webgpu = g;
      renderReported(w, g);
      var candidates = [];
      if (w.unmaskedRenderer) candidates.push(w.unmaskedRenderer);
      if (g.adapter && g.info && g.info.description) candidates.push(g.info.description);
      if (g.adapter && g.info && g.info.device && /[a-z]+\s*\d/i.test(g.info.device)) candidates.push(g.info.device);
      if (w.renderer && !GENERIC.test(String(w.renderer).trim())) candidates.push(w.renderer);

      var software = candidates.some(isSoftware) || (!candidates.length && isSoftware(w.renderer));
      var parsed = null, rawName = '';
      for (var k = 0; k < candidates.length && !parsed; k++) {
        if (isSoftware(candidates[k])) continue;
        var cleaned = cleanName(candidates[k]);
        var pr = parseModel(cleaned);
        if (pr) { parsed = pr; rawName = cleaned; }
      }
      state.detected = parsed;
      state.detectedRaw = parsed ? rawName : '';
      if (!parsed) {
        for (var q = 0; q < candidates.length && !state.detectedRaw; q++) {
          if (!isSoftware(candidates[q])) state.detectedRaw = cleanName(candidates[q]);
        }
      }
      if (parsed) {
        showResult(parsed, rawName, 'detected');
      } else {
        var reason;
        if (!w.supported && !g.adapter) reason = 'This browser did not provide graphics information (WebGL is not available). Choose your graphics card below.';
        else if (software) reason = 'Your browser reported software rendering instead of a graphics card model, which can happen when hardware graphics acceleration is off. Choose your graphics card below.';
        else if (candidates.length) reason = 'Your browser reported "' + cleanName(candidates[0]) + '", which does not name a specific graphics card model. Some browsers hide or generalize the GPU name for privacy. Choose your graphics card below.';
        else reason = 'Your browser did not share the graphics card name. Some browsers hide it for privacy. Choose your graphics card below.';
        showResult(null, '', 'unidentified', reason);
      }
      if (state.chosen) applyChoice();
    });
  }

  /* ---------- Fallback chooser ---------- */
  var OTHER_MODELS = {
    'NVIDIA GeForce RTX 50 series': ['GeForce RTX 5090', 'GeForce RTX 5080', 'GeForce RTX 5070 Ti', 'GeForce RTX 5070', 'GeForce RTX 5060 Ti', 'GeForce RTX 5060', 'GeForce RTX 5050'],
    'NVIDIA GeForce': ['GeForce RTX 4090', 'GeForce RTX 4080 SUPER', 'GeForce RTX 4080', 'GeForce RTX 4070 Ti SUPER', 'GeForce RTX 4070 Ti', 'GeForce RTX 4070 SUPER', 'GeForce RTX 4070', 'GeForce RTX 4060 Ti', 'GeForce RTX 4060',
      'GeForce RTX 3090 Ti', 'GeForce RTX 3090', 'GeForce RTX 3080 Ti', 'GeForce RTX 3080', 'GeForce RTX 3070 Ti', 'GeForce RTX 3070', 'GeForce RTX 3060 Ti', 'GeForce RTX 3060', 'GeForce RTX 3050',
      'GeForce RTX 2080 Ti', 'GeForce RTX 2080', 'GeForce RTX 2070', 'GeForce RTX 2060', 'GeForce GTX 1660 Ti', 'GeForce GTX 1660 SUPER', 'GeForce GTX 1660', 'GeForce GTX 1650',
      'GeForce GTX 1080 Ti', 'GeForce GTX 1080', 'GeForce GTX 1070', 'GeForce GTX 1060', 'GeForce GTX 1050 Ti'],
    'AMD Radeon': ['Radeon RX 9070 XT', 'Radeon RX 9070', 'Radeon RX 9060 XT', 'Radeon RX 7900 XTX', 'Radeon RX 7900 XT', 'Radeon RX 7800 XT', 'Radeon RX 7700 XT', 'Radeon RX 7600',
      'Radeon RX 6900 XT', 'Radeon RX 6800 XT', 'Radeon RX 6800', 'Radeon RX 6700 XT', 'Radeon RX 6600 XT', 'Radeon RX 6600', 'Radeon RX 6500 XT',
      'Radeon RX 5700 XT', 'Radeon RX 5600 XT', 'Radeon RX 580', 'Radeon RX 570'],
    'Intel Arc': ['Intel Arc B580', 'Intel Arc B570', 'Intel Arc A770', 'Intel Arc A750', 'Intel Arc A580', 'Intel Arc A380']
  };

  function buildChooser() {
    var sel = $('tyg-select');
    if (sel) sel.addEventListener('change', function () { if (sel.value) renderFunnelCard(sel.options[sel.selectedIndex].textContent); });
    while (sel.options.length > 1) sel.remove(1);
    var oldGroups = sel.querySelectorAll('optgroup');
    for (var i = 0; i < oldGroups.length; i++) oldGroups[i].remove();
    Object.keys(OTHER_MODELS).forEach(function (grp) {
      var og = el('optgroup'); og.label = grp;
      OTHER_MODELS[grp].forEach(function (n) { var o = el('option', null, n); o.value = n; og.appendChild(o); });
      sel.appendChild(og);
    });
  }

  function applyChoice() {
    var val = state.chosen;
    var box = $('tyg-chosen');
    if (!val) { box.hidden = true; return; }
    box.hidden = false;
    $('tyg-chosen-model').textContent = val;
    var parsed = parseModel(val.replace(/\s+\d+GB$/, ''));
    renderFunnelCard(parsed ? parsed.chip : val);
  }

  /* ---------- Exact model and specs ----------
     PCI chip names: PCI ID Project pci.ids 2026.12.20 subset (BSD-3-Clause).
     Database name check: @pmndrs/detect-gpu v6.0.36 (MIT). No performance tier is shown. */
  var VENDOR_IDS = { intel: '8086', nvidia: '10de', amd: '1002', ati: '1002' };
  var pciDbPromise = null;
  function loadPciDb() {
    if (!pciDbPromise) pciDbPromise = fetch('./data/gpu-pci-ids.json').then(function (r) { if (!r.ok) throw new Error('pci'); return r.json(); });
    return pciDbPromise;
  }

  function reportedStrings() {
    var w = state.webgl || {}, g = state.webgpu || {}, list = [];
    if (w.unmaskedRenderer) list.push(String(w.unmaskedRenderer));
    if (w.unmaskedVendor) list.push(String(w.unmaskedVendor));
    if (g.adapter && g.info) { ['description', 'device', 'vendor'].forEach(function (k) { if (g.info[k]) list.push(String(g.info[k])); }); }
    if (w.renderer) list.push(String(w.renderer));
    return list;
  }

  function findPciIds() {
    var strs = reportedStrings();
    for (var i = 0; i < strs.length; i++) {
      var s = strs[i];
      var m = s.match(/VEN_([0-9A-F]{4}).*?DEV_([0-9A-F]{4})/i);
      if (m) return { vendor: m[1].toLowerCase(), device: m[2].toLowerCase(), from: s };
      m = s.match(/\[(0x[0-9A-F]{4}|[0-9A-F]{4}):([0-9A-F]{4})\]/i);
      if (m) return { vendor: m[1].toLowerCase().replace('0x', ''), device: m[2].toLowerCase(), from: s };
      m = s.match(/\(0x0000([0-9A-F]{4})\)/i);
      if (m) {
        var vm = s.match(/^ANGLE \(([^,]+),/i);
        var vendor = vm ? VENDOR_IDS[vm[1].trim().toLowerCase()] : null;
        if (!vendor) {
          var all = strs.join(' ');
          vendor = /nvidia/i.test(all) ? '10de' : /intel/i.test(all) ? '8086' : /\b(amd|ati|radeon)\b/i.test(all) ? '1002' : null;
        }
        return { vendor: vendor, device: m[1].toLowerCase(), from: s };
      }
    }
    return null;
  }

  function fillDl(dl, rows) {
    dl.textContent = '';
    rows.forEach(function (r) { if (r[1]) row(dl, r[0], r[1]); });
  }

  function renderPci() {
    var dl = $('tyg-pci-dl'), note = $('tyg-pci-note');
    if (!dl) return Promise.resolve();
    var ids = findPciIds();
    var detectedName = state.detectedRaw || '';
    if (isSoftware(reportedStrings().join(' '))) {
      fillDl(dl, [['Graphics', 'Software rendering (no graphics chip)']]);
      note.textContent = 'Your browser is drawing with software instead of a graphics chip, so there is no chip to look up.';
      return Promise.resolve();
    }
    if (!ids) {
      fillDl(dl, [['PCI device ID', 'Not included in your browser\'s report']]);
      note.textContent = 'Your browser did not include a PCI device ID. Chrome and Edge on Windows usually include it; Safari, Firefox with privacy protection, and many phones do not. The local detection tool below can read it from your operating system.';
      return Promise.resolve();
    }
    if (!ids.vendor) {
      fillDl(dl, [['PCI device ID', ids.device]]);
      note.textContent = 'Your browser included a device ID but not the maker, so the chip cannot be looked up.';
      return Promise.resolve();
    }
    return loadPciDb().then(function (db) {
      var name = db[ids.vendor] && db[ids.vendor][ids.device];
      var vendorName = { '8086': 'Intel', '10de': 'NVIDIA', '1002': 'AMD' }[ids.vendor] || ids.vendor;
      fillDl(dl, [
        ['PCI vendor and device ID', ids.vendor + ':' + ids.device + ' (' + vendorName + ')'],
        ['Chip name in pci.ids', name || 'Unrecognized PCI ID'],
        ['Reported by your browser as', detectedName || cleanName(ids.from)]
      ]);
      var generic = /^(intel\s+)?(intel\s+)?graphics$/i.test(detectedName) || /^(amd\s+)?radeon(\s+graphics)?$/i.test(detectedName);
      var sub = $('tyg-sub');
      var model = $('tyg-model');
      var statusEl = $('tyg-status');
      if (name && !state.chosen && model && !state.pciHeadingApplied) {
        // Show the chip name from pci.ids as the heading; keep the browser-reported name visible below it.
        state.pciHeadingApplied = true;
        state.headingBeforePci = model.textContent;
        model.textContent = name;
        if (statusEl) statusEl.textContent = state.detected ? 'Chip identified from the PCI device ID' : 'Chip identified from the PCI device ID in your browser\'s report';
        var mk = $('tyg-maker');
        if (mk && !mk.textContent) mk.textContent = vendorName;
        var multi = /\//.test(name);
        var extra = ' Chip name from the PCI ID Project database, looked up from PCI device ID ' + ids.vendor + ':' + ids.device + ' in your browser\'s report.';
        if (multi) extra += ' This chip ID covers several retail models, so it does not identify one exact retail model.';
        else extra += ' A chip name is not always the same as one exact retail model.';
        extra += ' The browser does not report memory size (VRAM) or the card brand.';
        if (sub) {
          if (!state.detected) {
            sub.textContent = 'Reported by your browser as: ' + (detectedName || cleanName(ids.from)) + '.' + extra;
            var card = $('tyg-result'); if (card) card.setAttribute('data-state', 'detected');
          } else if (sub.textContent.indexOf('PCI ID Project database') < 0) {
            sub.textContent += extra;
          }
        }
      }
      if (name && generic) note.textContent = 'Your browser gave only a general name, but the PCI device ID identifies the chip as "' + name + '". A chip name can cover more than one retail model, and it does not give the memory size.';
      else if (name) note.textContent = 'The chip name comes from the PCI ID Project database. It can cover more than one retail model, and it does not give the memory size or the card brand.';
      else note.textContent = 'This PCI device ID is not in the bundled pci.ids list, so the chip name is not shown.';
    }).catch(function () {
      fillDl(dl, [['PCI vendor and device ID', ids.vendor + ':' + ids.device]]);
      note.textContent = 'The PCI chip name list could not be loaded.';
    });
  }

  var detectGpuPromise = null;
  function loadDetectGpu() {
    if (!detectGpuPromise) detectGpuPromise = import('../vendor/detect-gpu/index.mjs');
    return detectGpuPromise;
  }

  function norm(s) {
    return String(s || '').toLowerCase().replace(/\(r\)|\(tm\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
      .replace(/^(nvidia|amd|ati|intel)\s+/, '').replace(/^(nvidia|amd|ati|intel)\s+/, '');
  }

  function runDatabaseCheck(nameOverride, sourceLabel) {
    var dl = $('tyg-db-dl'), note = $('tyg-db-note');
    if (!dl) return Promise.resolve();
    var name = nameOverride || state.detectedRaw || '';
    if (!name) {
      var strs = reportedStrings();
      name = strs.length ? cleanName(strs[0]) : '';
    }
    if (!name || isSoftware(reportedStrings().join(' ')) && !nameOverride) {
      fillDl(dl, [['Browser-reported name', name || 'None'], ['Database result', isSoftware(reportedStrings().join(' ')) ? 'Software rendering, no graphics chip name to look up' : 'No graphics name to look up']]);
      note.textContent = 'The database check needs a graphics name from your browser.';
      return Promise.resolve();
    }
    var mobileUA = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    return loadDetectGpu().then(function (mod) {
      // Fixed reference screen size, so the lookup never depends on the visitor's screen or window size.
      var base = { benchmarksURL: './vendor/detect-gpu/benchmarks' };
      function look(mob) { return mod.getGPUTier({ benchmarksURL: base.benchmarksURL, override: { renderer: name, isMobile: mob, screenSize: { width: 1920, height: 1080 } } }); }
      return look(mobileUA).then(function (first) {
        if (first && first.type === 'BENCHMARK') return first;
        return look(!mobileUA).then(function (second) { return (second && (second.type === 'BENCHMARK' || second.type === 'BLOCKLISTED')) ? second : first; });
      });
    }).then(function (res) {
      var rows = [['Name checked', name], ['Source', sourceLabel || 'Detected from your browser']];
      if (res && res.type === 'BENCHMARK' && res.gpu) {
        var a = norm(name), b = norm(res.gpu);
        var at = ' ' + a + ' ', bt = ' ' + b + ' ';
        if (a === b) {
          rows.push(['Database result', 'Listed: "' + res.gpu + '"']);
          note.textContent = 'The reported name is listed in the @pmndrs/detect-gpu database. This confirms the name only. The database does not include memory size, and this page does not show a performance rating.';
        } else if (a.length >= 4 && bt.indexOf(at) >= 0) {
          rows.push(['Database result', 'Listed under a longer name: "' + res.gpu + '"']);
          note.textContent = 'The database lists this name as part of a longer entry name. This confirms the name only. The database does not include memory size, and this page does not show a performance rating.';
        } else {
          rows.push(['Database result', 'No exact entry for this name']);
          note.textContent = 'The database has no entry with exactly this name. The detection result above still shows what your browser reported.';
        }
      } else if (res && res.type === 'BLOCKLISTED') {
        rows.push(['Database result', 'Listed as a software or blocked renderer']);
        note.textContent = 'This name is a software renderer or an old renderer that @pmndrs/detect-gpu blocks.';
      } else {
        rows.push(['Database result', 'Custom / unlisted entry']);
        note.textContent = 'This name is not in the @pmndrs/detect-gpu database. The detection result above still shows the name your browser reported.';
      }
      fillDl(dl, rows);
    }).catch(function () {
      fillDl(dl, [['Database result', 'Could not load']]);
      note.textContent = 'The local @pmndrs/detect-gpu database could not be loaded.';
    });
  }


  /* ---------- Windows PowerShell paste-and-decode (100% local in browser) ---------- */
  var localPciDbPromise = null;
  function loadLocalPciDb() {
    if (!localPciDbPromise) {
      localPciDbPromise = fetch('./data/pci-ids-gpu.json').then(function (r) {
        if (!r.ok) throw new Error('local-pci-db');
        return r.json();
      });
    }
    return localPciDbPromise;
  }

  function parseByteValue(raw) {
    if (raw == null) return null;
    var s = String(raw).trim();
    if (!s) return null;
    // PowerShell REG_BINARY byte array: {0, 0, 0, 8} or {0, 0, 0, 128, 0, 0, 0, 0}
    var bm = s.match(/^\{([0-9,\s]+)\}$/);
    if (bm) {
      var parts = bm[1].split(',').map(function (x) { return parseInt(x.trim(), 10); }).filter(function (n) { return !isNaN(n) && n >= 0 && n <= 255; });
      if (parts.length === 4 || parts.length === 8) {
        var total = 0;
        for (var i = parts.length - 1; i >= 0; i--) total = total * 256 + parts[i];
        return total > 0 ? total : null;
      }
      return null;
    }
    if (/^0x[0-9a-f]+$/i.test(s)) {
      var h = parseInt(s, 16);
      return (!isNaN(h) && h > 0) ? h : null;
    }
    var clean = s.replace(/[,_\s]/g, '');
    if (/^\d+$/.test(clean)) {
      var n = Number(clean);
      return (isFinite(n) && n > 0) ? n : null;
    }
    return null;
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return null;
    var gb = bytes / 1073741824;
    if (gb >= 1) return gb.toFixed(gb >= 10 ? 1 : 2).replace(/\.00$/, '.0') + ' GB';
    var mb = bytes / 1048576;
    if (mb >= 1) return Math.round(mb) + ' MB';
    return bytes.toLocaleString('en-US') + ' bytes';
  }

  function extractPnpIds(str) {
    if (!str) return null;
    var s = String(str);
    var vm = s.match(/VEN_([0-9A-Fa-f]{4})/i);
    var dm = s.match(/DEV_([0-9A-Fa-f]{4})/i);
    if (!vm || !dm) {
      // Also allow 8086:a7ac format
      var colon = s.match(/\b([0-9A-Fa-f]{4}):([0-9A-Fa-f]{4})\b/);
      if (colon) return { ven: colon[1].toLowerCase(), dev: colon[2].toLowerCase(), subVen: null, subDev: null };
      return null;
    }
    var sm = s.match(/SUBSYS_([0-9A-Fa-f]{4})([0-9A-Fa-f]{4})/i);
    return {
      ven: vm[1].toLowerCase(),
      dev: dm[1].toLowerCase(),
      subDev: sm ? sm[1].toLowerCase() : null,
      subVen: sm ? sm[2].toLowerCase() : null
    };
  }

  function parsePastedWindowsOutput(text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var blocks = [];
    var cur = null;
    var lastKey = null;

    function pushCur() {
      if (cur && Object.keys(cur).length) blocks.push(cur);
      cur = null;
      lastKey = null;
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) {
        pushCur();
        continue;
      }
      var kv = line.match(/^([A-Za-z0-9_.]+)\s*:\s*(.*)$/);
      if (kv) {
        var key = kv[1].trim();
        var val = kv[2].trim();
        if (!cur) cur = {};
        if (Object.prototype.hasOwnProperty.call(cur, key)) {
          pushCur();
          cur = {};
        }
        cur[key] = val;
        lastKey = key;
      } else if (cur && lastKey && /^\s+/.test(line)) {
        // PowerShell Format-List wrapped continuation line
        var cont = line.trim();
        cur[lastKey] = cur[lastKey] ? (cur[lastKey] + cont) : cont;
      }
    }
    pushCur();

    var adapters = [];
    var regs = [];
    for (var b = 0; b < blocks.length; b++) {
      var obj = blocks[b];
      if (obj.Name || obj.PNPDeviceID || obj.VideoProcessor || obj.AdapterRAM || obj.DriverVersion) {
        adapters.push(obj);
      } else if (obj.DriverDesc || obj['HardwareInformation.qwMemorySize'] != null || obj['HardwareInformation.MemorySize'] != null) {
        regs.push(obj);
      }
    }

    // Fallback: raw PCI\VEN_... strings pasted without Format-List keys
    if (!adapters.length) {
      var rawMatches = String(text || '').match(/PCI\\VEN_[0-9A-Fa-f]{4}&DEV_[0-9A-Fa-f]{4}[^\s"']*/gi) || [];
      var seen = {};
      for (var r = 0; r < rawMatches.length; r++) {
        var idStr = rawMatches[r];
        if (seen[idStr.toLowerCase()]) continue;
        seen[idStr.toLowerCase()] = true;
        adapters.push({ PNPDeviceID: idStr });
      }
    }

    // Attach matching registry memory info to each adapter
    var usedReg = {};
    return adapters.map(function (a, idx) {
      var regMatch = null;
      var aName = (a.Name || '').trim().toLowerCase();
      if (aName) {
        for (var j = 0; j < regs.length; j++) {
          if (usedReg[j]) continue;
          if ((regs[j].DriverDesc || '').trim().toLowerCase() === aName) {
            regMatch = regs[j];
            usedReg[j] = true;
            break;
          }
        }
      }
      if (!regMatch && regs.length === adapters.length && !usedReg[idx]) {
        regMatch = regs[idx];
        usedReg[idx] = true;
      }
      return { adapter: a, reg: regMatch };
    });
  }

  var LAPTOP_OEMS = {
    '17aa': true, '1028': true, '103c': true, '1025': true, '1179': true,
    '144d': true, '104d': true, '1558': true, '1d05': true, '1e26': true, '1f1c': true
  };

  function resolveMemoryInfo(adapter, reg, chipName, ven) {
    var FOUR_GB_CAP = 4293918720; // ~4095 MiB 32-bit cap threshold
    var nameAll = ((adapter.Name || '') + ' ' + (chipName || '') + ' ' + (adapter.VideoProcessor || '')).toLowerCase();
    var isIntegrated = (ven === '8086' && !/\barc\s+[ab]\d{3}/i.test(nameAll)) ||
      /uhd graphics|iris|hd graphics|intel\(r\) graphics|raptor lake|meteor lake|alder lake|tiger lake|vega \d|radeon\(tm\) graphics|radeon graphics\b/i.test(nameAll);

    var qw = reg ? parseByteValue(reg['HardwareInformation.qwMemorySize']) : null;
    if (qw) {
      var txt = formatBytes(qw) + ' dedicated VRAM (64-bit registry value)';
      if (isIntegrated && qw < 1073741824) {
        txt += '. Integrated graphics use shared system RAM; check Windows Settings or Task Manager > Performance > GPU for total dedicated + shared GPU memory.';
      }
      return txt;
    }

    var mem32 = reg ? parseByteValue(reg['HardwareInformation.MemorySize']) : null;
    if (mem32) {
      if (mem32 >= FOUR_GB_CAP) {
        return 'At least 4.0 GB (32-bit registry HardwareInformation.MemorySize caps at 4 GB; check Task Manager > Performance > GPU for true VRAM)';
      }
      var mTxt = formatBytes(mem32) + ' dedicated (from 32-bit registry HardwareInformation.MemorySize)';
      if (isIntegrated) mTxt += '. Integrated graphics also use shared system RAM; check Windows Settings or Task Manager > Performance > GPU for dedicated + shared GPU memory.';
      return mTxt;
    }

    var wmiRam = parseByteValue(adapter.AdapterRAM);
    if (wmiRam) {
      if (wmiRam >= FOUR_GB_CAP) {
        return 'At least 4.0 GB (WMI AdapterRAM is 32-bit and caps at 4 GB; check Task Manager > Performance > GPU for exact VRAM)';
      }
      var wTxt = '~' + formatBytes(wmiRam) + ' reported by WMI AdapterRAM';
      if (isIntegrated) {
        wTxt += ' (integrated graphics use shared system RAM; Windows Settings or Task Manager > Performance > GPU shows exact dedicated + shared GPU memory)';
      } else {
        wTxt += ' (64-bit registry qwMemorySize was not provided)';
      }
      return wTxt;
    }

    if (isIntegrated) {
      return 'Shared system memory (HardwareInformation.qwMemorySize was blank — common for integrated graphics). Check Windows Settings or Task Manager > Performance > GPU for dedicated + shared GPU memory.';
    }
    return 'Not included in pasted output. Include the registry command above or check Task Manager > Performance > GPU for exact dedicated VRAM.';
  }

  function renderDecodedGpus(entries, db) {
    var out = $('tyg-decode-out');
    out.textContent = '';
    out.hidden = false;

    if (!entries.length) {
      out.appendChild(el('p', 'tyg-decode-err', 'No Windows GPU fields or PCI IDs were found in the pasted text. Copy the full output from the PowerShell command above (including Name and PNPDeviceID) and try again.'));
      return;
    }

    entries.forEach(function (entry, idx) {
      var a = entry.adapter;
      var reg = entry.reg;
      var ids = extractPnpIds(a.PNPDeviceID);
      var ven = ids ? ids.ven : null;
      var dev = ids ? ids.dev : null;
      var subVen = ids ? ids.subVen : null;
      var subDev = ids ? ids.subDev : null;

      var chipMaker = (ven && db.vendors && db.vendors[ven]) ? db.vendors[ven] : null;
      var chipName = (ven && dev && db.devices && db.devices[ven] && db.devices[ven][dev]) ? db.devices[ven][dev] : null;
      var boardModel = (ven && dev && subVen && subDev && subVen !== '0000' && db.subsystems && db.subsystems[ven + ':' + dev])
        ? db.subsystems[ven + ':' + dev][subVen + ':' + subDev]
        : null;
      var subVendorName = (subVen && subVen !== '0000' && db.vendors && db.vendors[subVen]) ? db.vendors[subVen] : null;

      var card = el('article', 'tyg-decode-card');
      var head = el('div', 'tyg-decode-head');
      head.appendChild(el('span', 'tyg-decode-badge', entries.length > 1 ? ('GPU ' + (idx + 1) + ' of ' + entries.length) : 'Decoded GPU'));
      if (chipMaker) head.appendChild(el('span', 'model-badge', chipMaker));
      card.appendChild(head);

      var titleText = chipName || a.Name || (ven && dev ? ('PCI device ' + ven + ':' + dev) : 'Graphics adapter');
      card.appendChild(el('h4', 'tyg-decode-title', titleText));

      var dl = el('dl', 'tyg-dl');
      if (chipName) row(dl, 'Exact GPU chip (pci.ids)', chipName + (chipMaker ? ' (' + chipMaker + ')' : ''));
      else if (ven && dev) row(dl, 'Exact GPU chip (pci.ids)', 'PCI ID ' + ven + ':' + dev);

      if (a.Name) {
        var osName = a.Name;
        if (a.VideoProcessor && a.VideoProcessor.toLowerCase() !== a.Name.toLowerCase()) {
          osName += ' — ' + a.VideoProcessor;
        }
        row(dl, 'OS adapter name', osName);
      }

      if (ven && dev) {
        var pciStr = ven + ':' + dev;
        if (subVen && subDev && subVen !== '0000') pciStr += '  |  subsystem ' + subVen + ':' + subDev;
        row(dl, 'PCI IDs', pciStr);
      }

      // Board model row only when pci.ids lists this subsystem (Dec 20, 2026, Sam: no negativity).
      if (boardModel) {
        row(dl, 'Board model', boardModel);
      }

      if (subVendorName) {
        var makerNote = subVendorName;
        if (subVen === ven) {
          makerNote += ' (same as chip maker — common for reference cards and integrated graphics)';
        } else if (LAPTOP_OEMS[subVen]) {
          makerNote += ' (laptop / PC maker)';
        } else {
          makerNote += ' (board brand / subsystem vendor)';
        }
        row(dl, 'Board / laptop maker', makerNote);
      }

      if (a.DriverVersion) row(dl, 'Driver version', a.DriverVersion);
      row(dl, 'Memory / VRAM', resolveMemoryInfo(a, reg, chipName, ven));
      card.appendChild(dl);

      if (chipName && chipName.indexOf('/') >= 0) {
        card.appendChild(el('p', 'tyg-decode-note', 'Note: this PCI chip ID covers more than one retail model in pci.ids.'));
      }
      out.appendChild(card);
    });
  }

  function initPasteDecoder() {
    var copyBtn = $('tyg-copy-cmd');
    var copyStatus = $('tyg-copy-status');
    var cmdEl = $('tyg-ps-cmd');
    var input = $('tyg-paste-input');
    var decodeBtn = $('tyg-decode-btn');
    var clearBtn = $('tyg-decode-clear');
    var out = $('tyg-decode-out');
    if (!decodeBtn || !input) return;

    if (copyBtn && cmdEl) {
      copyBtn.addEventListener('click', function () {
        var text = cmdEl.textContent || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            if (copyStatus) copyStatus.textContent = 'Command copied — paste it into Windows PowerShell.';
          }).catch(function () {
            if (copyStatus) copyStatus.textContent = 'Select and copy the command above.';
          });
        } else if (copyStatus) {
          copyStatus.textContent = 'Select and copy the command above.';
        }
      });
    }

    function runDecode() {
      var raw = input.value || '';
      if (!raw.trim()) {
        out.textContent = '';
        out.hidden = false;
        out.appendChild(el('p', 'tyg-decode-err', 'Paste the output from Windows PowerShell first, then click Decode my GPU.'));
        return;
      }
      decodeBtn.disabled = true;
      decodeBtn.textContent = 'Decoding…';
      loadLocalPciDb().then(function (db) {
        var entries = parsePastedWindowsOutput(raw);
        renderDecodedGpus(entries, db);
      }).catch(function () {
        out.textContent = '';
        out.hidden = false;
        out.appendChild(el('p', 'tyg-decode-err', 'Could not load the local PCI ID database (./data/pci-ids-gpu.json).'));
      }).then(function () {
        decodeBtn.disabled = false;
        decodeBtn.textContent = 'Decode my GPU';
      });
    }

    decodeBtn.addEventListener('click', runDecode);
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        input.value = '';
        out.textContent = '';
        out.hidden = true;
        input.focus();
      });
    }
  }

  /* ---------- Init ---------- */
  function init() {
    if (!$('tyg-result')) return;
    buildChooser();
    initPasteDecoder();
    $('tyg-choose-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = $('tyg-select').value;
      if (!v) return;
      state.chosen = v;
      applyChoice();
      runDatabaseCheck(v.replace(/\s+\d+GB$/, ''), 'The model you selected');
      $('tyg-chosen').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    $('tyg-choose-link').addEventListener('click', function (e) {
      e.preventDefault();
      $('tyg-fallback').hidden = false;
      $('tyg-select').focus();
      $('tyg-fallback').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    detect().then(function () {
      return Promise.all([renderPci(), runDatabaseCheck()]);
    }).then(function () {
      window.__tygReady = true;
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
