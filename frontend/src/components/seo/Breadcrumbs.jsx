import React from 'react';
import { Link } from 'react-router-dom';
import JsonLd from './JsonLd';
import { breadcrumbJsonLd } from '../../data/seoConfig';
import '../../styles/components/Breadcrumbs.css';

/**
 * Visible breadcrumb trail + BreadcrumbList schema.
 * items: [{ name, path }] — last item may omit path (current page).
 */
const Breadcrumbs = ({ items = [] }) => {
  if (!items.length) return null;

  const schemaItems = items.map((item, index) => ({
    name: item.name,
    path: item.path || (index === 0 ? '/' : items[index - 1]?.path) || '/',
  }));

  return (
    <>
      <JsonLd id="breadcrumb-jsonld" data={breadcrumbJsonLd(schemaItems)} />
      <nav className="seo-breadcrumbs" aria-label="Breadcrumb">
        <ol>
          {items.map((item, index) => {
            const isLast = index === items.length - 1;
            return (
              <li key={`${item.name}-${index}`}>
                {isLast || !item.path ? (
                  <span aria-current={isLast ? 'page' : undefined}>{item.name}</span>
                ) : (
                  <Link to={item.path}>{item.name}</Link>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
};

export default Breadcrumbs;
