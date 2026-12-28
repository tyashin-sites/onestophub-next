/**
 * JSON-LD for a `<script type="application/ld+json">`. `<` and `>` are escaped,
 * so a `</script>` inside a product name or a review cannot end the tag and run
 * as HTML (stored XSS; VAPT 2026-10-27). Never put JSON.stringify() in the
 * script directly.
 */
export function jsonLdHtml(data: unknown): { __html: string } {
  return {
    __html: JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e'),
  };
}
