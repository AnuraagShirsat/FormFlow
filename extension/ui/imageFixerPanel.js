/**
 * FormFlow - Photo and Signature Fixer UI Panel
 * File: /extension/ui/imageFixerPanel.js
 *
 * Renders the interactive Photo and Signature Fixer tab within the FormFlow widget:
 * - Fetches portal photo/signature specifications via GET_SPECS background message.
 * - Allows selecting target government portal and switching between Photo and Signature modes.
 * - Warns user if a specification is unverified (spec.verified === false) with chip:
 *   'Unverified: check on the official portal'. Never claims a spec is verified.
 * - Displays warning chip 'File is smaller than the portal minimum' if result size < spec.minKB.
 * - Provides file selection and side-by-side before/after preview comparison.
 * - Displays dimensions in pixels and sizes in KB.
 * - Provides one-click download for the optimized artifact.
 * - ZERO inline styles; all styling handled via adoptedStyleSheets classes.
 */

(function (root) {
  'use strict';

  // Ensure FormFlow and UI namespaces exist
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

  // Fallback specs in offline dummy mode (never claims a spec is verified)
  var BUILTIN_FALLBACK_SPECS = [
    {
      id: 'ssp-karnataka',
      name: 'Karnataka State Scholarship Portal (SSP Post-Matric)',
      photo: { widthPx: 200, heightPx: 230, minKB: 10, maxKB: 50, formats: ['jpeg', 'jpg'] },
      signature: { widthPx: 140, heightPx: 60, minKB: 5, maxKB: 50, formats: ['jpeg', 'jpg'] }
    },
    {
      id: 'nsp-national',
      name: 'National Scholarship Portal (NSP)',
      photo: { widthPx: 200, heightPx: 230, minKB: 10, maxKB: 50, formats: ['jpeg', 'jpg'] },
      signature: { widthPx: 140, heightPx: 60, minKB: 5, maxKB: 20, formats: ['jpeg', 'jpg'] }
    },
    {
      id: 'mock-scholarship-portal',
      name: 'FormFlow Mock Scholarship Portal (Hackathon Test Form)',
      photo: { widthPx: 200, heightPx: 200, minKB: 20, maxKB: 100, formats: ['jpeg', 'jpg', 'png'] },
      signature: { widthPx: 200, heightPx: 100, minKB: 10, maxKB: 50, formats: ['jpeg', 'jpg', 'png'] },
      verified: false
    }
  ];

  /**
   * Renders the Photo and Signature Fixer panel.
   *
   * @param {HTMLElement} container Parent DOM element.
   * @param {Object} ctx Context: { useDummy }
   */
  function renderFixerPanel(container, ctx) {
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    var specsList = BUILTIN_FALLBACK_SPECS;
    var selectedPortalId = specsList[0].id;
    var selectedMode = 'photo'; // 'photo' | 'signature'
    var currentFile = null;
    var currentOptimizedResult = null;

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

    // Dynamic containers
    var noticeBox = el('div', null, { class: 'ff-hidden' });
    var statusBox = el('div', null, { class: 'ff-hidden' });
    var previewContainer = el('div', null, { class: 'ff-hidden' });

    function showStatus(msg, isError) {
      statusBox.className = isError ? 'ff-card ff-chip-red' : 'ff-card ff-chip-green';
      statusBox.textContent = msg;
      statusBox.classList.remove('ff-hidden');
    }

    function clearStatus() {
      statusBox.textContent = '';
      statusBox.className = 'ff-hidden';
    }

    /**
     * Updates unverified specification notice.
     * Task 7: If a spec has verified:false, show chip 'Unverified: check on the official portal' next to the spec name.
     * Never claims a spec is verified.
     */
    function updateNotice() {
      while (noticeBox.firstChild) {
        noticeBox.removeChild(noticeBox.firstChild);
      }

      var currentSpec = specsList.find(function (s) { return s.id === selectedPortalId; }) || specsList[0];
      if (currentSpec && currentSpec.verified === false) {
        noticeBox.className = 'ff-m-top-10';
        var unverifiedChip = el('span', 'Unverified: check on the official portal', {
          class: 'ff-chip ff-chip-amber'
        });
        noticeBox.appendChild(unverifiedChip);
        noticeBox.classList.remove('ff-hidden');
      } else {
        noticeBox.className = 'ff-hidden';
      }
    }

    // Portal Dropdown
    var portalSelect = el('select', null, {
      class: 'ff-btn ff-select',
      id: 'ff-portal-spec-select'
    });

    function populatePortalSelect() {
      while (portalSelect.firstChild) {
        portalSelect.removeChild(portalSelect.firstChild);
      }
      specsList.forEach(function (s) {
        var optLabel = s.name + (s.verified === false ? ' (Unverified)' : '');
        portalSelect.appendChild(el('option', optLabel, { value: s.id }));
      });
      portalSelect.value = selectedPortalId;
      updateNotice();
    }

    portalSelect.addEventListener('change', function () {
      selectedPortalId = portalSelect.value;
      updateNotice();
      if (currentFile) {
        processSelectedImage(currentFile);
      }
    });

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

    // File input and picker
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

    /**
     * Executes image optimization through imageFixer.js.
     * @param {File} file
     */
    function processSelectedImage(file) {
      clearStatus();
      cleanupUrls();
      while (previewContainer.firstChild) {
        previewContainer.removeChild(previewContainer.firstChild);
      }
      previewContainer.classList.add('ff-hidden');

      var currentSpecObj = specsList.find(function (s) { return s.id === selectedPortalId; }) || specsList[0];
      var targetSpec = (selectedMode === 'photo') ? currentSpecObj.photo : currentSpecObj.signature;

      showStatus('Optimizing image dimensions and JPEG compression...', false);

      // Create preview URL for original
      if (root.FormFlow.ui.createSafeObjectURL) {
        beforePreviewUrl = root.FormFlow.ui.createSafeObjectURL(file);
      }

      if (root.FormFlow.ui && typeof root.FormFlow.ui.fixImage === 'function') {
        root.FormFlow.ui.fixImage(file, targetSpec).then(function (result) {
          if (!result || result.error) {
            showStatus(result && result.error ? result.error : 'Optimization failed.', true);
            return;
          }

          currentOptimizedResult = result;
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

    /**
     * Renders side-by-side preview comparison and download button.
     * Task 7: If the spec has minKB and the result is smaller, show warning chip 'File is smaller than the portal minimum'.
     *
     * @param {File} original
     * @param {Object} optimized
     * @param {Object} spec
     */
    function renderComparison(original, optimized, spec) {
      while (previewContainer.firstChild) {
        previewContainer.removeChild(previewContainer.firstChild);
      }

      var origKB = Math.round((original.size / 1024) * 10) / 10;

      // Original card
      var origImg = el('img', null, {
        src: beforePreviewUrl,
        alt: 'Original image preview',
        class: 'ff-preview-img'
      });

      var origCard = el('div', null, { class: 'ff-card ff-preview-card' }, [
        el('div', 'Original Image', { class: 'ff-card-header' }),
        origImg,
        el('div', origKB + ' KB', { class: 'ff-subtext' })
      ]);

      // Optimized card
      var optImg = el('img', null, {
        src: afterPreviewUrl,
        alt: 'Optimized image preview',
        class: 'ff-preview-img ff-preview-img-opt'
      });

      var optCardChildren = [
        el('div', 'Optimized (' + selectedMode.toUpperCase() + ')', { class: 'ff-card-header' }),
        optImg,
        el('div', optimized.widthPx + 'x' + optimized.heightPx + ' px', { class: 'ff-preview-dim' }),
        el('div', optimized.sizeKB + ' KB (max ' + spec.maxKB + ' KB)', { class: 'ff-preview-size' })
      ];

      // Check minKB threshold (Task 7)
      var targetMinKB = (spec && typeof spec.minKB === 'number') ? spec.minKB : null;
      if (targetMinKB !== null && optimized.sizeKB < targetMinKB) {
        optCardChildren.push(
          el('div', 'File is smaller than the portal minimum', {
            class: 'ff-chip ff-chip-amber ff-m-top-10'
          })
        );
      }

      var optCard = el('div', null, { class: 'ff-card ff-preview-card' }, optCardChildren);

      var comparisonRow = el('div', null, { class: 'ff-comparison-row' }, [origCard, optCard]);

      // Download button
      var downloadBtn = el('button', 'Download ' + selectedMode + '.jpg', {
        type: 'button',
        class: 'ff-btn ff-btn-primary ff-w-full ff-m-top-10'
      });

      downloadBtn.addEventListener('click', function () {
        if (!optimized || !optimized.blob) return;
        var downloadUrl = URL.createObjectURL(optimized.blob);
        var a = document.createElement('a');
        a.href = downloadUrl;
        a.download = selectedMode + '_' + selectedPortalId + '.jpg';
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

    // Build overall layout with clean CSS classes
    container.appendChild(el('div', '1. Select Target Portal Specifications', { class: 'ff-section-title' }));
    container.appendChild(portalSelect);
    container.appendChild(noticeBox);
    container.appendChild(el('div', '2. Select Upload Category', { class: 'ff-section-title' }));
    container.appendChild(modeBar);
    container.appendChild(chooseBtn);
    container.appendChild(fileInput);
    container.appendChild(statusBox);
    container.appendChild(previewContainer);

    // Fetch real specs from background worker
    if (ctx && ctx.useDummy) {
      specsList = BUILTIN_FALLBACK_SPECS;
      populatePortalSelect();
    } else if (typeof root.FormFlow.sendToBackground === 'function') {
      root.FormFlow.sendToBackground('GET_SPECS').then(function (res) {
        if (res && res.success && res.data && Array.isArray(res.data.specs) && res.data.specs.length > 0) {
          specsList = res.data.specs;
        } else {
          specsList = BUILTIN_FALLBACK_SPECS;
        }
        populatePortalSelect();
      }).catch(function () {
        specsList = BUILTIN_FALLBACK_SPECS;
        populatePortalSelect();
      });
    } else {
      specsList = BUILTIN_FALLBACK_SPECS;
      populatePortalSelect();
    }
  }

  // Expose to window.FormFlow.ui
  root.FormFlow.ui.renderFixerPanel = renderFixerPanel;

  // Support CommonJS testing environments
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      renderFixerPanel: renderFixerPanel,
      BUILTIN_FALLBACK_SPECS: BUILTIN_FALLBACK_SPECS
    };
  }
})(typeof self !== 'undefined' ? self : this);
