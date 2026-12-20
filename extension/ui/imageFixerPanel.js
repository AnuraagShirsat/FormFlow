/**
 * FormFlow - Photo and Signature Fixer UI Panel
 * File: /extension/ui/imageFixerPanel.js
 *
 * Determines photo/signature requirements strictly from the current page:
 * 1. Matches curated specs.json entry ONLY when window.location.hostname matches spec.sourceUrl host.
 * 2. Otherwise parses dimensions/KB limits deterministically from scanned file/photo field text.
 * 3. Otherwise asks the user to enter width (px), height (px), and max KB manually.
 *
 * ZERO inline styles; all styling handled via adoptedStyleSheets classes.
 */

(function (root) {
  'use strict';

  root.FormFlow = root.FormFlow || {};
  root.FormFlow.ui = root.FormFlow.ui || {};

  var el = (root.FormFlow.ui && root.FormFlow.ui.el) ? root.FormFlow.ui.el : function (tag, text, attrs, children) {
    var node = document.createElement(tag);
    if (text !== null && text !== undefined && text !== '') node.textContent = String(text);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    }
    if (children) {
      if (Array.isArray(children)) children.forEach(function (c) { if (c) node.appendChild(c); });
      else node.appendChild(children);
    }
    return node;
  };

  /**
   * Matches a curated portal spec ONLY when the current page hostname equals the spec's sourceUrl hostname.
   * @param {Array} specsList
   * @param {string} hostname
   * @returns {Object|null}
   */
  function findMatchingPortalSpec(specsList, hostname) {
    if (!Array.isArray(specsList) || !hostname || typeof hostname !== 'string') {
      return null;
    }
    var targetHost = hostname.trim().toLowerCase();
    if (!targetHost) return null;

    for (var i = 0; i < specsList.length; i++) {
      var spec = specsList[i];
      if (!spec || typeof spec.sourceUrl !== 'string' || !spec.sourceUrl) continue;
      try {
        var specHost = new URL(spec.sourceUrl).hostname.toLowerCase();
        if (specHost === targetHost) {
          return spec;
        }
      } catch (e) {
        // Ignore malformed sourceUrl
      }
    }
    return null;
  }
  root.FormFlow.ui.findMatchingPortalSpec = findMatchingPortalSpec;

  /**
   * Deterministically parses photo/signature pixel dimensions and KB limits from scanned field label/hint text.
   * @param {Array} scannedFields
   * @returns {Object|null}
   */
  function parsePhotoLimitsFromFields(scannedFields) {
    if (!Array.isArray(scannedFields) || scannedFields.length === 0) return null;

    var candidateFields = scannedFields.filter(function (f) {
      if (!f || typeof f !== 'object') return false;
      if (String(f.type || '').toLowerCase() === 'file') return true;
      var combined = [f.id, f.label, f.hint].filter(Boolean).join(' ').toLowerCase();
      return /\b(photo|photograph|signature|sign)\b/.test(combined);
    });

    if (candidateFields.length === 0) return null;

    var widthPx = null;
    var heightPx = null;
    var maxKB = null;
    var minKB = null;

    for (var i = 0; i < candidateFields.length; i++) {
      var f = candidateFields[i];
      var text = [f.label, f.hint].filter(Boolean).join(' ');

      if (widthPx === null || heightPx === null) {
        var dimMatch = text.match(/(\d{2,4})\s*[x×*]\s*(\d{2,4})\s*(?:px|pixels?)?/i);
        if (dimMatch) {
          widthPx = parseInt(dimMatch[1], 10);
          heightPx = parseInt(dimMatch[2], 10);
        }
      }

      if (minKB === null) {
        var minMatch = text.match(/(?:min(?:imum)?|>=|>)\s*(\d+(?:\.\d+)?)\s*(kb|mb)/i);
        if (minMatch) {
          var minVal = parseFloat(minMatch[1]);
          minKB = minMatch[2].toLowerCase() === 'mb' ? Math.round(minVal * 1024) : Math.round(minVal);
        }
      }

      if (maxKB === null) {
        var maxMatch = text.match(/(?:max(?:imum)?|up\s*to|<=|<)\s*(\d+(?:\.\d+)?)\s*(kb|mb)/i)
          || text.match(/(\d+(?:\.\d+)?)\s*(kb|mb)/i);
        if (maxMatch) {
          var maxVal = parseFloat(maxMatch[1]);
          maxKB = maxMatch[2].toLowerCase() === 'mb' ? Math.round(maxVal * 1024) : Math.round(maxVal);
        }
      }
    }

    if (maxKB === null && (widthPx === null || heightPx === null)) {
      return null;
    }

    var result = {
      widthPx: widthPx,
      heightPx: heightPx,
      maxKB: maxKB,
      formats: ['jpeg', 'jpg']
    };
    if (minKB !== null) {
      result.minKB = minKB;
    }
    return result;
  }
  root.FormFlow.ui.parsePhotoLimitsFromFields = parsePhotoLimitsFromFields;

  /**
   * Renders the Photo and Signature Fixer panel.
   *
   * @param {HTMLElement} container Parent DOM element.
   * @param {Object} ctx Context: { scannedFields }
   */
  function renderFixerPanel(container, ctx) {
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    var scannedFields = (ctx && Array.isArray(ctx.scannedFields)) ? ctx.scannedFields : [];
    var matchedPortalSpec = null;
    var parsedFieldSpec = null;
    var selectedMode = 'photo'; // 'photo' | 'signature'
    var currentFile = null;

    var beforePreviewUrl = null;
    var afterPreviewUrl = null;

    function cleanupUrls() {
      if (beforePreviewUrl && root.FormFlow.ui.revokeSafeObjectURL) {
        root.FormFlow.ui.revokeSafeObjectURL(beforePreviewUrl);
        beforePreviewUrl = null;
      }
      if (afterPreviewUrl && root.FormFlow.ui.revokeSafeObjectURL) {
        root.FormFlow.ui.revokeSafeObjectURL(afterPreviewUrl);
        afterPreviewUrl = null;
      }
    }

    var sourceInfoBox = el('div', 'Checking page requirements...', { class: 'ff-card ff-subtext' });
    var noticeBox = el('div', null, { class: 'ff-hidden' });
    var manualBox = el('div', null, { class: 'ff-card ff-hidden' });
    var statusBox = el('div', null, { class: 'ff-hidden' });
    var previewContainer = el('div', null, { class: 'ff-hidden' });

    var widthInput = el('input', null, {
      type: 'number',
      min: '10',
      max: '4000',
      placeholder: 'Width (px)',
      class: 'ff-btn ff-review-input'
    });
    var heightInput = el('input', null, {
      type: 'number',
      min: '10',
      max: '4000',
      placeholder: 'Height (px)',
      class: 'ff-btn ff-review-input'
    });
    var maxKbInput = el('input', null, {
      type: 'number',
      min: '1',
      max: '10240',
      placeholder: 'Max size (KB)',
      class: 'ff-btn ff-review-input'
    });

    manualBox.appendChild(el('div', 'Enter portal photo/signature limits:', { class: 'ff-card-header' }));
    manualBox.appendChild(widthInput);
    manualBox.appendChild(heightInput);
    manualBox.appendChild(maxKbInput);

    function showStatus(msg, isError) {
      statusBox.className = isError ? 'ff-card ff-chip-red' : 'ff-card ff-chip-green';
      statusBox.textContent = msg;
      statusBox.classList.remove('ff-hidden');
    }

    function clearStatus() {
      statusBox.textContent = '';
      statusBox.className = 'ff-hidden';
    }

    function resolveActiveSpec() {
      if (matchedPortalSpec) {
        return selectedMode === 'photo' ? matchedPortalSpec.photo : matchedPortalSpec.signature;
      }
      var w = parseInt(widthInput.value, 10);
      var h = parseInt(heightInput.value, 10);
      var kb = parseInt(maxKbInput.value, 10);
      if (w > 0 && h > 0 && kb > 0) {
        var spec = { widthPx: w, heightPx: h, maxKB: kb, formats: ['jpeg', 'jpg'] };
        if (parsedFieldSpec && typeof parsedFieldSpec.minKB === 'number') {
          spec.minKB = parsedFieldSpec.minKB;
        }
        return spec;
      }
      return null;
    }

    function applyResolvedRequirements() {
      while (noticeBox.firstChild) {
        noticeBox.removeChild(noticeBox.firstChild);
      }

      if (matchedPortalSpec) {
        sourceInfoBox.textContent = 'Matched portal: ' + matchedPortalSpec.name;
        manualBox.classList.add('ff-hidden');
        if (matchedPortalSpec.verified === false) {
          noticeBox.className = 'ff-m-top-10';
          noticeBox.appendChild(el('span', 'Unverified: check on the official portal', { class: 'ff-chip ff-chip-amber' }));
          noticeBox.classList.remove('ff-hidden');
        } else {
          noticeBox.className = 'ff-hidden';
        }
        return;
      }

      parsedFieldSpec = parsePhotoLimitsFromFields(scannedFields);
      manualBox.classList.remove('ff-hidden');

      if (parsedFieldSpec) {
        sourceInfoBox.textContent = 'Detected limits from this form\'s field text (editable below):';
        if (parsedFieldSpec.widthPx) widthInput.value = String(parsedFieldSpec.widthPx);
        if (parsedFieldSpec.heightPx) heightInput.value = String(parsedFieldSpec.heightPx);
        if (parsedFieldSpec.maxKB) maxKbInput.value = String(parsedFieldSpec.maxKB);
      } else {
        sourceInfoBox.textContent = 'No size limits detected on this page. Enter the portal\'s photo/signature requirements below.';
      }
      noticeBox.className = 'ff-hidden';
    }

    // Mode Toggle (Photo vs Signature)
    var photoBtn = el('button', 'Passport Photo', {
      type: 'button',
      class: 'ff-btn ff-btn-primary ff-flex-1'
    });
    var sigBtn = el('button', 'Signature', {
      type: 'button',
      class: 'ff-btn ff-flex-1'
    });

    function setMode(mode) {
      selectedMode = mode;
      if (mode === 'photo') {
        photoBtn.className = 'ff-btn ff-btn-primary ff-flex-1';
        sigBtn.className = 'ff-btn ff-flex-1';
      } else {
        photoBtn.className = 'ff-btn ff-flex-1';
        sigBtn.className = 'ff-btn ff-btn-primary ff-flex-1';
      }
      if (currentFile) {
        processSelectedImage(currentFile);
      }
    }

    photoBtn.addEventListener('click', function () { setMode('photo'); });
    sigBtn.addEventListener('click', function () { setMode('signature'); });

    var modeBar = el('div', null, { class: 'ff-mode-bar' }, [photoBtn, sigBtn]);

    var fileInput = el('input', null, {
      type: 'file',
      class: 'ff-hidden',
      id: 'ff-fixer-file-input'
    });

    var chooseBtn = el('button', 'Choose image to optimize', {
      type: 'button',
      class: 'ff-btn ff-btn-primary ff-w-full'
    });

    chooseBtn.addEventListener('click', function () {
      fileInput.click();
    });

    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files[0]) {
        currentFile = fileInput.files[0];
        processSelectedImage(currentFile);
      }
    });

    function processSelectedImage(file) {
      clearStatus();
      cleanupUrls();
      while (previewContainer.firstChild) {
        previewContainer.removeChild(previewContainer.firstChild);
      }
      previewContainer.classList.add('ff-hidden');

      var targetSpec = resolveActiveSpec();
      if (!targetSpec) {
        showStatus('Please enter valid width (px), height (px), and max KB before optimizing.', true);
        return;
      }

      showStatus('Optimizing image dimensions and JPEG compression...', false);

      if (root.FormFlow.ui.createSafeObjectURL) {
        beforePreviewUrl = root.FormFlow.ui.createSafeObjectURL(file);
      }

      if (root.FormFlow.ui && typeof root.FormFlow.ui.fixImage === 'function') {
        root.FormFlow.ui.fixImage(file, targetSpec).then(function (result) {
          if (!result || result.error) {
            showStatus(result && result.error ? result.error : 'Optimization failed.', true);
            return;
          }

          if (root.FormFlow.ui.createSafeObjectURL) {
            afterPreviewUrl = root.FormFlow.ui.createSafeObjectURL(result.blob);
          }

          clearStatus();
          renderComparison(file, result, targetSpec);
        }).catch(function (err) {
          showStatus(err && err.message ? err.message : 'Processing error.', true);
        });
      } else {
        showStatus('Image fixer utility is not initialized.', true);
      }
    }

    function renderComparison(original, optimized, spec) {
      while (previewContainer.firstChild) {
        previewContainer.removeChild(previewContainer.firstChild);
      }

      var origKB = Math.round((original.size / 1024) * 10) / 10;

      var origCard = el('div', null, { class: 'ff-card ff-preview-card' }, [
        el('div', 'Original Image', { class: 'ff-card-header' }),
        el('img', null, { src: beforePreviewUrl, alt: 'Original image preview', class: 'ff-preview-img' }),
        el('div', origKB + ' KB', { class: 'ff-subtext' })
      ]);

      var optCardChildren = [
        el('div', 'Optimized (' + selectedMode.toUpperCase() + ')', { class: 'ff-card-header' }),
        el('img', null, { src: afterPreviewUrl, alt: 'Optimized image preview', class: 'ff-preview-img ff-preview-img-opt' }),
        el('div', optimized.widthPx + 'x' + optimized.heightPx + ' px', { class: 'ff-preview-dim' }),
        el('div', optimized.sizeKB + ' KB (max ' + spec.maxKB + ' KB)', { class: 'ff-preview-size' })
      ];

      var targetMinKB = (spec && typeof spec.minKB === 'number') ? spec.minKB : null;
      if (targetMinKB !== null && optimized.sizeKB < targetMinKB) {
        optCardChildren.push(
          el('div', 'File is smaller than the portal minimum', { class: 'ff-chip ff-chip-amber ff-m-top-10' })
        );
      }

      var optCard = el('div', null, { class: 'ff-card ff-preview-card' }, optCardChildren);
      var comparisonRow = el('div', null, { class: 'ff-comparison-row' }, [origCard, optCard]);

      var downloadBtn = el('button', 'Download ' + selectedMode + '.jpg', {
        type: 'button',
        class: 'ff-btn ff-btn-primary ff-w-full ff-m-top-10'
      });

      downloadBtn.addEventListener('click', function () {
        if (!optimized || !optimized.blob) return;
        var downloadUrl = URL.createObjectURL(optimized.blob);
        var a = document.createElement('a');
        a.href = downloadUrl;
        a.download = selectedMode + '.jpg';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () {
          URL.revokeObjectURL(downloadUrl);
        }, 1000);
      });

      previewContainer.appendChild(comparisonRow);
      previewContainer.appendChild(downloadBtn);
      previewContainer.classList.remove('ff-hidden');
    }

    container.appendChild(el('div', '1. Page Photo / Signature Requirements', { class: 'ff-section-title' }));
    container.appendChild(sourceInfoBox);
    container.appendChild(noticeBox);
    container.appendChild(manualBox);
    container.appendChild(el('div', '2. Select Upload Category', { class: 'ff-section-title' }));
    container.appendChild(modeBar);
    container.appendChild(chooseBtn);
    container.appendChild(fileInput);
    container.appendChild(statusBox);
    container.appendChild(previewContainer);

    var currentHost = (typeof window !== 'undefined' && window.location && window.location.hostname)
      ? window.location.hostname
      : '';

    if (typeof root.FormFlow.sendToBackground === 'function') {
      root.FormFlow.sendToBackground('GET_SPECS').then(function (res) {
        if (res && res.success && res.data && Array.isArray(res.data.specs)) {
          matchedPortalSpec = findMatchingPortalSpec(res.data.specs, currentHost);
        }
        applyResolvedRequirements();
      }).catch(function () {
        applyResolvedRequirements();
      });
    } else {
      applyResolvedRequirements();
    }
  }

  root.FormFlow.ui.renderFixerPanel = renderFixerPanel;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      renderFixerPanel: renderFixerPanel,
      findMatchingPortalSpec: findMatchingPortalSpec,
      parsePhotoLimitsFromFields: parsePhotoLimitsFromFields
    };
  }
})(typeof self !== 'undefined' ? self : this);
