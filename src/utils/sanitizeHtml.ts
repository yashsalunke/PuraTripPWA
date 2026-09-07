const ALLOWED_TAGS = new Set([
  'P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI',
  'A', 'H1', 'H2', 'H3', 'BLOCKQUOTE', 'DIV', 'SPAN',
]);

export const sanitizeHtml = (html: string): string => {
  if (typeof DOMParser === 'undefined') return '';

  const document = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const root = document.body;

  root.querySelectorAll('*').forEach((element) => {
    if (!ALLOWED_TAGS.has(element.tagName)) {
      if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED'].includes(element.tagName)) {
        element.remove();
      } else {
        element.replaceWith(...Array.from(element.childNodes));
      }
      return;
    }

    Array.from(element.attributes).forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      if (element.tagName === 'A' && name === 'href' && /^https?:\/\//i.test(attribute.value.trim())) {
        element.setAttribute('href', attribute.value.trim());
        return;
      }
      if (element.tagName === 'A' && name === 'target') {
        element.setAttribute('target', '_blank');
        return;
      }
      if (element.tagName === 'A' && name === 'rel') {
        element.setAttribute('rel', 'noopener noreferrer');
        return;
      }
      element.removeAttribute(attribute.name);
    });

    if (element.tagName === 'A') {
      const href = element.getAttribute('href');
      if (!href) {
        element.replaceWith(...Array.from(element.childNodes));
      } else {
        element.setAttribute('target', '_blank');
        element.setAttribute('rel', 'noopener noreferrer');
      }
    }
  });

  return root.innerHTML;
};
