import sanitizeHtml from "sanitize-html";

const allowedTags = [
  "p", "br", "h1", "h2", "h3", "h4", "strong", "em", "u", "s", "ul", "ol", "li",
  "blockquote", "a", "img", "table", "thead", "tbody", "tr", "th", "td", "hr",
];

export function sanitizeLessonHtml(value: string) {
  return sanitizeHtml(value, {
    allowedTags,
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["http", "https"] },
    disallowedTagsMode: "discard",
    transformTags: {
      a: (_tagName, attribs) => ({ tagName: "a", attribs: { ...attribs, rel: "noopener noreferrer", target: "_blank" } }),
    },
  });
}
