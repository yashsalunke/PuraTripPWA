import DOMPurify from 'dompurify';

// Keep the existing narrow rendering contract while delegating dangerous HTML
// parsing and protocol handling to the maintained sanitizer.
// Removes disallowed markup before rendering user content; the returned HTML controls safe Planner/TripDetails display.
export const sanitizeHtml = (html: string): string => DOMPurify.sanitize(String(html || ''), {
  ALLOWED_TAGS: [
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li',
    'a', 'h1', 'h2', 'h3', 'blockquote', 'div', 'span',
  ],
  ALLOWED_ATTR: ['href', 'target', 'rel'],
  ALLOW_DATA_ATTR: false,
  FORBID_TAGS: ['style', 'iframe', 'object', 'embed', 'form'],
  FORCE_BODY: true,
});
