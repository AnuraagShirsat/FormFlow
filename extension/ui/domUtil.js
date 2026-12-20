/**
 * FormFlow - Safe DOM Construction Utility
 * File: /extension/ui/domUtil.js
 *
 * Security helper for constructing DOM elements safely without XSS vulnerabilities.
 * Implements strict defense against Attack 11 (XSS via malicious webpage text, prompt
 * injection labels, or hostile HTML snippets).
 *
 * SECURITY INVARIANTS:
 * - Uses document.createElement exclusively.
 * - Sets text content ONLY with textContent (never innerHTML, outerHTML, or insertAdjacentHTML).
 * - Enforces a strict allow-list for element attributes.
 * - Explicitly rejects any attribute beginning with "on" (e.g. onclick, onerror, onload).
 * - Restricts "href" strictly to HTTPS URLs (rejecting javascript:, data:, and http: schemes).
 */

(function (root) {
  'use strict';

  // Ensure FormFlow and UI namespaces exist
  root.FormFlow = root.FormFlow || {};
  root.FormFlow.ui = root.FormFlow.ui || {};

  // Exact allow-list of safe attributes permitted on constructed elements
  var EXACT_ALLOWED_ATTRS = {
    'class': true,
    'id': true,
    'type': true,
    'role': true,
    'tabindex': true,
    'title': true,
    'placeholder': true,
    'value': true,
    'checked': true,
    'disabled': true,
    'for': true,
    'alt': true,
    'download': true
  };

  /**
   * Validates whether an attribute name and value are permissible.
   * @param {string} name Attribute name.
   * @param {any} value Attribute value.
   * @returns {boolean} True if attribute is allowed.
   */
  function isAttributeAllowed(name, value) {
    if (!name || typeof name !== 'string') {
      return false;
    }

    var lowerName = name.toLowerCase().trim();

    // CRITICAL: Reject any attribute starting with "on" (inline handler defense for attack 11)
    if (lowerName.indexOf('on') === 0) {
      return false;
    }

    // Allow-list checks
    if (EXACT_ALLOWED_ATTRS[lowerName]) {
      return true;
    }

    // Allow aria-* accessibility attributes
    if (lowerName.indexOf('aria-') === 0) {
      return true;
    }

    // Allow data-* dataset attributes
    if (lowerName.indexOf('data-') === 0) {
      return true;
    }

    // Allow href ONLY when it starts with https:
    if (lowerName === 'href') {
      return typeof value === 'string' && value.trim().toLowerCase().indexOf('https:') === 0;
    }

    // Allow src ONLY for safe local/image schemes (blob:, data:image/, chrome-extension://, https:)
    if (lowerName === 'src') {
      if (typeof value !== 'string') return false;
      var trimmedSrc = value.trim().toLowerCase();
      return (
        trimmedSrc.indexOf('blob:') === 0 ||
        trimmedSrc.indexOf('data:image/') === 0 ||
        trimmedSrc.indexOf('chrome-extension://') === 0 ||
        trimmedSrc.indexOf('https:') === 0
      );
    }

    // Allow inline style ONLY if free of CSS injection vectors (url(), expression(), javascript:, @import, <)
    if (lowerName === 'style') {
      if (typeof value !== 'string') return false;
      var lowerStyle = value.toLowerCase();
      if (
        lowerStyle.indexOf('url(') !== -1 ||
        lowerStyle.indexOf('expression(') !== -1 ||
        lowerStyle.indexOf('javascript:') !== -1 ||
        lowerStyle.indexOf('@import') !== -1 ||
        lowerStyle.indexOf('<') !== -1
      ) {
        return false;
      }
      return true;
    }

    // All other attributes are rejected
    return false;
  }

  /**
   * Constructs a DOM element safely.
   * Sets text strictly via textContent. Filters attributes against a strict allow-list.
   *
   * @param {string} tag HTML tag name (e.g. 'div', 'button', 'span').
   * @param {string|number|null} [text] Optional text content (set ONLY via textContent).
   * @param {Object|null} [attrs] Key-value map of permitted attributes.
   * @param {Array<Node>|Node|null} [children] Child element(s) or text node(s).
   * @returns {HTMLElement} The created DOM element.
   */
  function el(tag, text, attrs, children) {
    if (!tag || typeof tag !== 'string') {
      throw new Error('FormFlow.ui.el requires a valid string tag name');
    }

    var element = document.createElement(tag);

    // Set text content strictly using textContent (Attack 11 XSS defense)
    if (text !== null && text !== undefined && text !== '') {
      element.textContent = String(text);
    }

    // Apply allowed attributes
    if (attrs && typeof attrs === 'object') {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        var val = attrs[key];

        if (isAttributeAllowed(key, val)) {
          var lowerKey = key.toLowerCase().trim();

          // Handle boolean attributes (checked, disabled)
          if (lowerKey === 'checked') {
            if (val) {
              element.setAttribute('checked', '');
              element.checked = true;
            } else {
              element.removeAttribute('checked');
              element.checked = false;
            }
          } else if (lowerKey === 'disabled') {
            if (val) {
              element.setAttribute('disabled', '');
              element.disabled = true;
            } else {
              element.removeAttribute('disabled');
              element.disabled = false;
            }
          } else if (lowerKey === 'value' && ('value' in element)) {
            element.setAttribute('value', String(val));
            element.value = String(val);
          } else {
            element.setAttribute(key, String(val));
          }
        }
      }
    }

    // Append child elements or nodes
    if (children) {
      if (Array.isArray(children)) {
        for (var j = 0; j < children.length; j++) {
          var child = children[j];
          if (child && child.nodeType) {
            element.appendChild(child);
          } else if (child !== null && child !== undefined && child !== '') {
            element.appendChild(document.createTextNode(String(child)));
          }
        }
      } else if (children.nodeType) {
        element.appendChild(children);
      } else if (children !== null && children !== undefined && children !== '') {
        element.appendChild(document.createTextNode(String(children)));
      }
    }

    return element;
  }

  /**
   * Returns the scrollTop to persist from a body element, preserving the prior
   * saved value when the body is missing or not a real content body (e.g. loading/error).
   * @param {number} prevSaved Previously saved scrollTop.
   * @param {{ scrollTop?: number }|null} bodyEl Current .ff-body element.
   * @param {boolean} isContentBody True when bodyEl holds normal tab content.
   * @returns {number}
   */
  function getNextSavedScrollTop(prevSaved, bodyEl, isContentBody) {
    var fallback = (typeof prevSaved === 'number' && isFinite(prevSaved) && prevSaved > 0) ? prevSaved : 0;
    if (!isContentBody || !bodyEl || typeof bodyEl.scrollTop !== 'number' || !isFinite(bodyEl.scrollTop)) {
      return fallback;
    }
    return Math.max(0, bodyEl.scrollTop);
  }

  /**
   * Computes the scrollTop to apply to a newly rendered .ff-body element.
   * @param {number} savedScrollTop Last known scrollTop for savedTab.
   * @param {string|null} savedTab Tab id that savedScrollTop belongs to.
   * @param {string} activeTab Currently active tab id.
   * @param {number} maxScroll Maximum scrollable offset (scrollHeight - clientHeight).
   * @param {boolean} isContentBody True when the new body holds normal tab content.
   * @returns {number}
   */
  function computeRestoredScrollTop(savedScrollTop, savedTab, activeTab, maxScroll, isContentBody) {
    if (!isContentBody || !savedTab || savedTab !== activeTab) {
      return 0;
    }
    if (typeof savedScrollTop !== 'number' || !isFinite(savedScrollTop) || savedScrollTop <= 0) {
      return 0;
    }
    var clampedMax = (typeof maxScroll === 'number' && isFinite(maxScroll) && maxScroll > 0) ? maxScroll : 0;
    return Math.min(savedScrollTop, clampedMax);
  }

  /**
   * Computes the minimum scrollTop adjustment needed so an expanded card is
   * fully visible within the .ff-body viewport ("nearest" behavior).
   * If the card is taller than the viewport, aligns the card's top to the viewport top.
   * @param {number} currentScrollTop Current .ff-body.scrollTop.
   * @param {number} viewportHeight Visible height of .ff-body (clientHeight).
   * @param {number} cardTop Card top offset relative to .ff-body content origin.
   * @param {number} cardHeight Rendered height of the expanded card.
   * @returns {number}
   */
  function computeRevealCardScrollTop(currentScrollTop, viewportHeight, cardTop, cardHeight) {
    var scroll = (typeof currentScrollTop === 'number' && isFinite(currentScrollTop) && currentScrollTop > 0)
      ? currentScrollTop
      : 0;
    if (
      typeof viewportHeight !== 'number' || !isFinite(viewportHeight) || viewportHeight <= 0 ||
      typeof cardTop !== 'number' || !isFinite(cardTop) ||
      typeof cardHeight !== 'number' || !isFinite(cardHeight) || cardHeight < 0
    ) {
      return scroll;
    }

    if (cardHeight >= viewportHeight || cardTop < scroll) {
      return Math.max(0, cardTop);
    }

    var cardBottom = cardTop + cardHeight;
    var viewportBottom = scroll + viewportHeight;
    if (cardBottom > viewportBottom) {
      return Math.max(0, cardBottom - viewportHeight);
    }

    return scroll;
  }

  // Expose to window.FormFlow.ui
  root.FormFlow.ui.el = el;
  root.FormFlow.ui.getNextSavedScrollTop = getNextSavedScrollTop;
  root.FormFlow.ui.computeRestoredScrollTop = computeRestoredScrollTop;
  root.FormFlow.ui.computeRevealCardScrollTop = computeRevealCardScrollTop;

  // Support CommonJS testing environments
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      el: el,
      isAttributeAllowed: isAttributeAllowed,
      getNextSavedScrollTop: getNextSavedScrollTop,
      computeRestoredScrollTop: computeRestoredScrollTop,
      computeRevealCardScrollTop: computeRevealCardScrollTop
    };
  }
})(typeof self !== 'undefined' ? self : this);
