/** Tells search engines in their own format what a page is about, see https://schema.org. */
export default function StructuredData({ data }: { data: Record<string, unknown> }) {
  const json = JSON.stringify({ "@context": "https://schema.org", ...data });

  return (
    <script
      type="application/ld+json"
      // With "<" written as \u003c, no text from the database can end this tag.
      dangerouslySetInnerHTML={{ __html: json.replace(/</g, "\\u003c") }}
    />
  );
}
