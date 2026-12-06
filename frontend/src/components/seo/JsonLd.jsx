import React from 'react';
import { Helmet } from 'react-helmet-async';

/** Inject one or more JSON-LD graph objects into the document head. */
const JsonLd = ({ id = 'jsonld', data }) => {
  if (!data) return null;
  const payload = Array.isArray(data) ? data.filter(Boolean) : [data].filter(Boolean);
  if (!payload.length) return null;

  return (
    <Helmet>
      {payload.map((item, index) => (
        <script
          // eslint-disable-next-line react/no-danger
          key={`${id}-${index}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(item) }}
        />
      ))}
    </Helmet>
  );
};

export default JsonLd;
