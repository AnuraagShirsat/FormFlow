/**
 * FormFlow - Document Upload & Field Review Panels
 * File: /extension/ui/review.js
 *
 * Implements the Document Upload tab and the Verification/Review tab:
 * 1. window.FormFlow.ui.renderUploadPanel(container, ctx)
 *    - Drag-and-drop zone + file chooser.
 *    - docType dropdown with: aadhaar, marksheet_10th, marksheet_12th, income_certificate, caste_certificate.
 *    - Validates files with window.FormFlow.ui.checkUpload(file). Files remain in memory only.
 *    - Real mode: sends base64 to EXTRACT_DOCUMENT background message. Dummy mode: uses dummy data.
 *    - Extracted fields: masks any 12-digit number / Aadhaar to 'XXXX XXXX 1234', never displays id_number.
 *    - Displays confidence chip per field and lets student untick any field before saving to profile.
 *    - Only ticked fields go to saveProfile.
 *
 * 2. window.FormFlow.ui.renderReviewPanel(container, ctx)
 *    - Creates review plan using window.FormFlow.createFillPlan(fields, profile).
 *    - Displays three tiers: green chip (will fill), amber chip (needs review) with reason and 'Use this' checkbox,
 *      and red chip (user fills manually).
 *    - Editable input updates local plan copy only; profile remains untouched.
 *    - "Fill form" passes FULL plan to window.FormFlow.fillFields (filler outlines red fields).
 *    - Displays result summary with returned counts: filled, needs your attention, missing.
 *    - Shows result.errors if any.
 *    - Provides working Undo button calling window.FormFlow.undoFill().
 *    - ZERO inline styles; all styling handled via adoptedStyleSheets classes.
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

  var SUPPORTED_EXTRACT_DOCS = [
    { value: 'aadhaar', label: 'Aadhaar Card', pattern: /\b(aadhaar|adhaar|uidai)\b/i },
    { value: 'marksheet_10th', label: '10th Marksheet', pattern: /\b(10th|sslc|matric|secondary|class\s*10)\b/i },
    { value: 'marksheet_12th', label: '12th Marksheet', pattern: /\b(12th|puc|hsc|higher\s*secondary|class\s*12)\b/i },
    { value: 'income_certificate', label: 'Income Certificate', pattern: /\bincome\b/i },
    { value: 'caste_certificate', label: 'Caste Certificate', pattern: /\b(caste|category|community|obc|sc\/st)\b/i }
  ];

  /**
   * Maps backend-returned requiredDocuments to the subset of document types
   * supported by /extract-document using deterministic keyword matching.
   *
   * @param {Array} requiredDocuments
   * @returns {Array<{value: string, label: string}>}
   */
  function mapRequiredDocsToSupportedTypes(requiredDocuments) {
    if (!Array.isArray(requiredDocuments) || requiredDocuments.length === 0) {
      return [];
    }
    var seen = {};
    var mapped = [];
    requiredDocuments.forEach(function (doc) {
      if (!doc || typeof doc.name !== 'string') return;
      var text = doc.name.trim();
      if (!text) return;

      var matchedAny = false;
      SUPPORTED_EXTRACT_DOCS.forEach(function (spec) {
        if (spec.pattern.test(text)) {
          matchedAny = true;
          if (!seen[spec.value]) {
            seen[spec.value] = true;
            mapped.push({ value: spec.value, label: spec.label });
          }
        }
      });

      // If a generic marksheet is mentioned without 10th/12th qualifier, include both marksheet extractors
      if (!matchedAny && /\bmarksheet\b|\bmarks\s*card\b/i.test(text)) {
        ['marksheet_10th', 'marksheet_12th'].forEach(function (val) {
          var spec = SUPPORTED_EXTRACT_DOCS.find(function (s) { return s.value === val; });
          if (spec && !seen[spec.value]) {
            seen[spec.value] = true;
            mapped.push({ value: spec.value, label: spec.label });
          }
        });
      }
    });
    return mapped;
  }
  root.FormFlow.ui.mapRequiredDocsToSupportedTypes = mapRequiredDocsToSupportedTypes;

  /**
   * 1. Render Document Upload Panel
   *
   * @param {HTMLElement} container Parent DOM element.
   * @param {Object} ctx Context: { requiredDocuments, getProfile(), saveProfile(updates), onProfileChanged() }
   */
  function renderUploadPanel(container, ctx) {
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    var requiredDocs = (ctx && Array.isArray(ctx.requiredDocuments)) ? ctx.requiredDocuments : [];
    var availableDocTypes = mapRequiredDocsToSupportedTypes(requiredDocs);

    if (availableDocTypes.length === 0) {
      container.appendChild(
        el('div', 'No extractable supporting documents are required for this form.', { class: 'ff-empty' })
      );
      return;
    }

    var selectedDocType = availableDocTypes[0].value;

    // Status message area
    var statusBox = el('div', null, { class: 'ff-hidden' });

    function showStatus(text, isError) {
      statusBox.className = isError ? 'ff-card ff-chip-red' : 'ff-card ff-chip-green';
      statusBox.textContent = text;
      statusBox.classList.remove('ff-hidden');
    }

    function clearStatus() {
      statusBox.textContent = '';
      statusBox.className = 'ff-hidden';
    }

    // Results container
    var resultsBox = el('div', null, { class: 'ff-hidden' });

    // Document Type Selector
    var docSelectOptions = availableDocTypes.map(function (dt) {
      return el('option', dt.label, { value: dt.value });
    });

    var docSelect = el('select', null, {
      class: 'ff-btn ff-select',
      id: 'ff-doc-type-select'
    }, docSelectOptions);

    docSelect.addEventListener('change', function () {
      selectedDocType = docSelect.value;
      clearStatus();
    });

    // Hidden native file input
    var fileInput = el('input', null, {
      type: 'file',
      class: 'ff-hidden',
      id: 'ff-file-input'
    });

    // "Choose file" trigger button
    var chooseBtn = el('button', 'Choose document file', {
      type: 'button',
      class: 'ff-btn ff-btn-primary'
    });

    chooseBtn.addEventListener('click', function () {
      fileInput.click();
    });

    // Drag and drop zone
    var dropZone = el('div', null, {
      class: 'ff-card ff-dropzone',
      role: 'region',
      tabindex: '0',
      'aria-label': 'Document file drop area'
    }, [
      el('div', '📁 Drag & drop document here', { class: 'ff-dropzone-title' }),
      el('div', 'Supports JPEG, PNG, or PDF up to 5 MB (files stay in memory only)', { class: 'ff-subtext' }),
      chooseBtn,
      fileInput
    ]);

    // Drag and drop event listeners using CSS classes
    dropZone.addEventListener('dragover', function (e) {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add('ff-dropzone-active');
    });

    dropZone.addEventListener('dragleave', function (e) {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove('ff-dropzone-active');
    });

    dropZone.addEventListener('drop', function (e) {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove('ff-dropzone-active');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleIncomingFile(e.dataTransfer.files[0]);
      }
    });

    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files[0]) {
        handleIncomingFile(fileInput.files[0]);
      }
    });

    /**
     * Handles file validation and AI extraction.
     * @param {File} file
     */
    function handleIncomingFile(file) {
      clearStatus();
      while (resultsBox.firstChild) {
        resultsBox.removeChild(resultsBox.firstChild);
      }
      resultsBox.classList.add('ff-hidden');

      showStatus('Validating file integrity...', false);

      // STEP 1: Pre-flight security verification via uploadChecks.js
      if (root.FormFlow.ui && typeof root.FormFlow.ui.checkUpload === 'function') {
        root.FormFlow.ui.checkUpload(file).then(function (checkRes) {
          if (!checkRes || !checkRes.ok) {
            showStatus((checkRes && checkRes.message) ? checkRes.message : 'Invalid document upload.', true);
            return;
          }
          // File passed client security checks
          executeExtraction(file);
        }).catch(function () {
          showStatus('File verification failed.', true);
        });
      } else {
        executeExtraction(file);
      }
    }

    /**
     * Dispatches file to real backend extraction.
     * @param {File} file
     */
    function executeExtraction(file) {
      showStatus('Extracting document information...', false);

      // Read to base64 WITHOUT the data: prefix
      var reader = new FileReader();
      reader.onload = function () {
        var dataUrl = reader.result;
        var commaIndex = dataUrl.indexOf(',');
        var base64Data = commaIndex !== -1 ? dataUrl.slice(commaIndex + 1) : dataUrl;
        var mimeType = file.type || 'image/jpeg';

        if (typeof root.FormFlow.sendToBackground === 'function') {
          root.FormFlow.sendToBackground('EXTRACT_DOCUMENT', {
            docType: selectedDocType,
            mimeType: mimeType,
            data: base64Data
          }).then(function (res) {
            if (res && res.success && res.data && res.data.fields) {
              processExtractionResults(res.data);
            } else {
              var err = (res && res.error && res.error.message)
                ? res.error.message
                : 'Document extraction failed. Please check that the backend is running.';
              showStatus(err, true);
            }
          }).catch(function () {
            showStatus('Network error during document extraction.', true);
          });
        } else {
          showStatus('Background connection unavailable.', true);
        }
      };

      reader.onerror = function () {
        showStatus('Failed to read file from memory.', true);
      };

      reader.readAsDataURL(file);
    }

    /**
     * Sanitizes extracted fields, renders checkbox review list, and allows user to untick fields before saving.
     * Task 6 invariants:
     * - Never displays an id_number or any 12-digit number.
     * - If an Aadhaar number arrives, shows only 'XXXX XXXX 1234'.
     * - Shows a confidence chip per field.
     * - Only ticked fields go to saveProfile.
     *
     * @param {Object} extractionResponse
     */
    function processExtractionResults(extractionResponse) {
      var rawFields = extractionResponse.fields || {};
      var itemsToReview = [];

      var sanitizeFn = (root.FormFlow.ui && typeof root.FormFlow.ui.sanitizeExtractedField === 'function')
        ? root.FormFlow.ui.sanitizeExtractedField
        : function (k, v) {
            if (!v) return { displayVal: null, saveKey: k, saveVal: null };
            var s = String(v).trim();
            var digits = s.replace(/\D/g, '');
            if (digits.length === 12) {
              return { displayVal: 'XXXX XXXX ' + digits.slice(-4), saveKey: 'aadhaarLast4', saveVal: digits.slice(-4) };
            }
            if (k.toLowerCase().includes('id_number') || k.toLowerCase() === 'idnumber') {
              return { displayVal: null, saveKey: k, saveVal: null };
            }
            return { displayVal: s, saveKey: k, saveVal: s };
          };

      Object.keys(rawFields).forEach(function (k) {
        var item = rawFields[k];
        if (!item || item.value === null || item.value === undefined) return;
        var conf = (typeof item.confidence === 'number') ? item.confidence : 0.8;
        if (conf < 0.4) return; // Drop extreme low confidence hallucinations

        var sanitized = sanitizeFn(k, item.value);
        if (!sanitized || !sanitized.displayVal) {
          // Never display forbidden id_number or invalid data
          return;
        }

        var labelName = (sanitized.saveKey === 'aadhaarLast4') ? 'Aadhaar (Last 4)' : k;

        itemsToReview.push({
          key: k,
          saveKey: sanitized.saveKey,
          labelName: labelName,
          displayVal: sanitized.displayVal,
          saveVal: sanitized.saveVal,
          confidence: conf
        });
      });

      // Clear existing results container
      while (resultsBox.firstChild) {
        resultsBox.removeChild(resultsBox.firstChild);
      }

      if (itemsToReview.length === 0) {
        showStatus('No verifiable fields found in document.', true);
        return;
      }

      showStatus('Document processed! Review extracted values below.', false);

      var resultsCard = el('div', null, { class: 'ff-card ff-extract-card' }, [
        el('div', 'Extracted Document Fields', { class: 'ff-card-header' }),
        el('div', 'Untick any field before saving if extraction is inaccurate:', { class: 'ff-card-body' })
      ]);

      var checkboxes = [];

      itemsToReview.forEach(function (it, idx) {
        var confPct = Math.round(it.confidence * 100);
        var chipClass = (it.confidence >= 0.7)
          ? 'ff-chip ff-chip-green'
          : (it.confidence >= 0.5 ? 'ff-chip ff-chip-amber' : 'ff-chip ff-chip-red');

        var cb = el('input', null, {
          type: 'checkbox',
          class: 'ff-checkbox',
          id: 'ff-extract-cb-' + idx,
          'aria-label': 'Include ' + it.labelName + ' in profile'
        });
        cb.checked = true; // Ticked by default

        checkboxes.push({
          checkbox: cb,
          saveKey: it.saveKey,
          saveVal: it.saveVal
        });

        var leftGroup = el('label', null, {
          class: 'ff-extract-left',
          for: 'ff-extract-cb-' + idx
        }, [
          cb,
          el('div', null, { class: 'ff-extract-meta' }, [
            el('span', it.labelName, { class: 'ff-extract-label' }),
            el('span', it.displayVal, { class: 'ff-extract-val' })
          ])
        ]);

        var rightChip = el('span', confPct + '% confidence', { class: chipClass });

        var row = el('div', null, { class: 'ff-extract-item' }, [
          leftGroup,
          rightChip
        ]);

        resultsCard.appendChild(row);
      });

      // "Save to profile" button: only ticked fields go to saveProfile
      var saveBtn = el('button', 'Save selected to profile', {
        type: 'button',
        class: 'ff-btn ff-btn-primary'
      });

      saveBtn.addEventListener('click', function () {
        var ticked = checkboxes.filter(function (entry) {
          return entry.checkbox.checked;
        });

        if (ticked.length === 0) {
          showStatus('No fields selected to save. Please tick at least one field.', true);
          return;
        }

        var updates = {};
        ticked.forEach(function (entry) {
          updates[entry.saveKey] = entry.saveVal;
        });

        if (ctx && typeof ctx.saveProfile === 'function') {
          saveBtn.setAttribute('disabled', '');
          saveBtn.textContent = 'Saving...';
          Promise.resolve(ctx.saveProfile(updates)).then(function () {
            saveBtn.textContent = 'Saved to profile ✓';
            showStatus('Saved ' + ticked.length + ' field(s) to profile.', false);
            if (typeof ctx.onProfileChanged === 'function') {
              ctx.onProfileChanged();
            }
          }).catch(function () {
            saveBtn.removeAttribute('disabled');
            saveBtn.textContent = 'Save selected to profile';
            showStatus('Failed to save profile updates.', true);
          });
        }
      });

      var actionRow = el('div', null, { class: 'ff-extract-actions' }, [saveBtn]);
      resultsCard.appendChild(actionRow);

      resultsBox.appendChild(resultsCard);
      resultsBox.classList.remove('ff-hidden');
    }

    // Build panel layout with clean semantic CSS classes
    container.appendChild(el('div', '1. Select Document Category', { class: 'ff-section-title' }));
    container.appendChild(docSelect);
    container.appendChild(el('div', '2. Upload Document File', { class: 'ff-section-title' }));
    container.appendChild(dropZone);
    container.appendChild(statusBox);
    container.appendChild(resultsBox);
  }

  /**
   * 2. Render Verification and Review Panel
   *
   * Tasks:
   * - Three tiers: green chip (will fill), amber chip (needs review) with reason and 'Use this' checkbox,
   *   red chip (user fills manually).
   * - Editable input updates local plan copy only; profile remains untouched.
   * - "Fill form" passes FULL plan to window.FormFlow.fillFields (filler outlines red fields).
   * - Displays result summary with returned counts: filled, needs your attention, missing.
   * - Shows result.errors if any.
   * - Keep Undo button.
   * - ZERO inline styles.
   *
   * @param {HTMLElement} container Parent DOM element.
   * @param {Object} ctx Context: { getFields(), getProfile() }
   */
  function renderReviewPanel(container, ctx) {
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    var fields = (ctx && typeof ctx.getFields === 'function') ? ctx.getFields() : [];
    var profile = (ctx && typeof ctx.getProfile === 'function') ? ctx.getProfile() : {};

    // Generate fill plan from matcher
    var rawPlan = (typeof root.FormFlow.createFillPlan === 'function')
      ? root.FormFlow.createFillPlan(fields, profile)
      : [];

    // Local deep copy of plan (edits change local copy only, never profile)
    var localPlan = rawPlan.map(function (p) {
      return {
        fieldId: p.fieldId,
        profileKey: p.profileKey, // safely null for unmatched fields
        value: p.value !== null && p.value !== undefined ? String(p.value) : '',
        confidence: typeof p.confidence === 'number' ? p.confidence : 0,
        status: p.status || 'red',
        approved: Boolean(p.approved),
        reason: p.reason || 'Missing or unverified'
      };
    });

    if (localPlan.length === 0) {
      container.appendChild(el('div', 'No form fields detected on this page.', { class: 'ff-empty' }));
      return;
    }

    var summaryBox = el('div', null, { class: 'ff-hidden' });

    function showSummary(text, isError) {
      summaryBox.className = isError ? 'ff-card ff-chip-red' : 'ff-card ff-chip-green';
      summaryBox.textContent = text;
      summaryBox.classList.remove('ff-hidden');
    }

    // Header intro
    var intro = el('div', 'Review matched profile values before filling. Green fields will fill automatically. Amber fields require confirmation. Red fields must be filled manually.', {
      class: 'ff-review-intro'
    });
    container.appendChild(intro);
    container.appendChild(summaryBox);

    // List of form field cards
    var list = el('div', null, { class: 'ff-review-list' });

    localPlan.forEach(function (planItem) {
      // Find matching field definition for display label
      var matchedField = fields.find(function (f) { return f.id === planItem.fieldId; });
      var fieldLabel = (matchedField && matchedField.label) ? matchedField.label : planItem.fieldId;

      // Status chip determination: green, amber, red
      var chipClass = 'ff-chip ff-chip-red';
      var chipLabel = 'Fill manually';

      if (planItem.status === 'green') {
        chipClass = 'ff-chip ff-chip-green';
        chipLabel = 'Will fill';
      } else if (planItem.status === 'amber') {
        chipClass = 'ff-chip ff-chip-amber';
        chipLabel = 'Needs review';
      }

      var chip = el('span', chipLabel, { class: chipClass });

      var reasonEl = el('div', planItem.reason, { class: 'ff-card-body' });

      // Amber tier: checkbox 'Use this' sets item.approved
      var amberApproveRow = null;
      if (planItem.status === 'amber') {
        var approveCb = el('input', null, {
          type: 'checkbox',
          class: 'ff-checkbox',
          id: 'ff-approve-' + planItem.fieldId,
          'aria-label': 'Use this value for ' + fieldLabel
        });
        if (planItem.approved) {
          approveCb.checked = true;
        }

        approveCb.addEventListener('change', function () {
          planItem.approved = approveCb.checked;
        });

        amberApproveRow = el('label', null, {
          class: 'ff-review-amber-row',
          for: 'ff-approve-' + planItem.fieldId
        }, [
          approveCb,
          el('span', 'Use this')
        ]);
      }

      // Editable input for user review/modification
      var valInput = el('input', null, {
        type: 'text',
        class: 'ff-btn ff-review-input',
        value: planItem.value,
        placeholder: 'Enter ' + fieldLabel
      });

      // User edit listener: Updates local plan copy only
      valInput.addEventListener('input', function () {
        planItem.value = valInput.value;
        if (valInput.value.trim() !== '') {
          planItem.status = 'green';
          chip.className = 'ff-chip ff-chip-green';
          chip.textContent = 'Will fill';
          reasonEl.textContent = 'User-provided value for form fill.';
          if (amberApproveRow && amberApproveRow.parentNode) {
            amberApproveRow.remove();
          }
        } else {
          planItem.status = 'red';
          chip.className = 'ff-chip ff-chip-red';
          chip.textContent = 'Fill manually';
          reasonEl.textContent = 'Field value cleared.';
        }
      });

      var cardChildren = [
        el('div', null, { class: 'ff-card-header' }, [
          el('span', fieldLabel, { class: 'ff-field-title' }),
          chip
        ]),
        valInput,
        reasonEl
      ];

      if (amberApproveRow) {
        cardChildren.push(amberApproveRow);
      }

      var card = el('div', null, { class: 'ff-card' }, cardChildren);
      list.appendChild(card);
    });

    container.appendChild(list);

    // Fill form and Undo action bar
    var fillBtn = el('button', 'Fill form', {
      type: 'button',
      class: 'ff-btn ff-btn-primary'
    });

    var undoBtn = el('button', 'Undo fill', {
      type: 'button',
      class: 'ff-btn',
      disabled: !((typeof root.FormFlow.canUndo === 'function') && root.FormFlow.canUndo())
    });

    // "Fill form" action: Passes FULL plan to window.FormFlow.fillFields (filler outlines red ones)
    fillBtn.addEventListener('click', function () {
      if (localPlan.length === 0) {
        showSummary('No form fields detected.', true);
        return;
      }

      if (typeof root.FormFlow.fillFields === 'function') {
        // Pass the FULL plan without filtering out red or amber items
        var result = root.FormFlow.fillFields(localPlan);

        // Derive filled, needs your attention, and missing counts from result and local plan
        var filled = (result && typeof result.filledCount === 'number')
          ? result.filledCount
          : ((result && typeof result.filled === 'number') ? result.filled : 0);

        var needsAttention = (result && typeof result.needsYourAttention === 'number')
          ? result.needsYourAttention
          : ((result && typeof result['needs your attention'] === 'number')
            ? result['needs your attention']
            : ((result && typeof result.needsAttentionCount === 'number')
              ? result.needsAttentionCount
              : localPlan.filter(function (p) { return p.status === 'amber' && !p.approved; }).length));

        var missing = (result && typeof result.missingCount === 'number')
          ? result.missingCount
          : ((result && typeof result.missing === 'number')
            ? result.missing
            : ((result && typeof result.skippedCount === 'number')
              ? result.skippedCount
              : localPlan.filter(function (p) { return p.status === 'red' || !p.value; }).length));

        var msg = filled + ' filled, ' + needsAttention + ' needs your attention, ' + missing + ' missing.';
        if (result && Array.isArray(result.errors) && result.errors.length > 0) {
          msg += ' Errors: ' + result.errors.join('; ');
        }

        var isError = (filled === 0 && (needsAttention > 0 || missing > 0));
        showSummary(msg, isError);

        // Update undo button state
        var canUndoNow = (typeof root.FormFlow.canUndo === 'function') && root.FormFlow.canUndo();
        if (canUndoNow) {
          undoBtn.removeAttribute('disabled');
          undoBtn.disabled = false;
        }
      }
    });

    // "Undo" action: Calls window.FormFlow.undoFill
    undoBtn.addEventListener('click', function () {
      if (typeof root.FormFlow.undoFill === 'function') {
        var undoRes = root.FormFlow.undoFill();
        showSummary('Undo complete: Restored ' + undoRes.restoredCount + ' field(s).', false);
        undoBtn.setAttribute('disabled', '');
        undoBtn.disabled = true;
      }
    });

    var actionBar = el('div', null, { class: 'ff-action-bar' }, [
      fillBtn,
      undoBtn
    ]);

    container.appendChild(actionBar);
  }

  // Expose render functions to window.FormFlow.ui
  root.FormFlow.ui.renderUploadPanel = renderUploadPanel;
  root.FormFlow.ui.renderReviewPanel = renderReviewPanel;

  // Support CommonJS testing environments
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      renderUploadPanel: renderUploadPanel,
      renderReviewPanel: renderReviewPanel,
      mapRequiredDocsToSupportedTypes: mapRequiredDocsToSupportedTypes
    };
  }
})(typeof self !== 'undefined' ? self : this);
