"use strict";
/** Small stand-in for sanitize-html: keeps allowed tags without attributes, drops everything else. */
module.exports = function sanitizeHtml(html, options = {}) {
  const allowed = new Set(options.allowedTags || []);
  return String(html || "")
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(\/?)([a-z][a-z0-9]*)\b[^>]*>/gi, (_, slash, tag) => (allowed.has(tag.toLowerCase()) ? `<${slash}${tag}>` : ""));
};
