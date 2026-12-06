import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Star, Eye, EyeOff, Trash2, ExternalLink } from 'lucide-react';
import {
  fetchAdminReviewsApi,
  updateReviewStatusApi,
  deleteReviewApi,
} from '../services/api';
import { toast } from '../lib/toast';
import { confirmToast } from '../lib/confirmToast';
import '../styles/pages/Reviews.css';

const STATUS_FILTERS = ['All', 'Published', 'Hidden'];

const Stars = ({ value = 0 }) => (
  <span className="admin-review-stars" aria-label={`${value} of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star
        key={n}
        size={13}
        fill={n <= Number(value) ? '#b08d3e' : 'none'}
        stroke={n <= Number(value) ? 'none' : '#c4c0b4'}
      />
    ))}
  </span>
);

const Reviews = () => {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const loadReviews = async () => {
    try {
      setLoading(true);
      const status = statusFilter === 'All' ? '' : statusFilter;
      const res = await fetchAdminReviewsApi(search.trim(), status);
      setReviews(res.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not load reviews.');
      setReviews([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(loadReviews, search ? 250 : 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter]);

  const handleToggleStatus = async (review) => {
    const next = review.status === 'Published' ? 'Hidden' : 'Published';
    try {
      await updateReviewStatusApi(review._id, next);
      toast.success(
        next === 'Hidden' ? 'Review hidden from storefront.' : 'Review published on storefront.'
      );
      loadReviews();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not update review.');
    }
  };

  const handleDelete = async (review) => {
    const ok = await confirmToast(
      `Delete review by ${review.customerName} on “${review.productName || review.productSlug}”?`
    );
    if (!ok) return;
    try {
      await deleteReviewApi(review._id);
      toast.success('Review deleted.');
      loadReviews();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not delete review.');
    }
  };

  const storePath = (review) => {
    const slug = review.productSlug || review.productId;
    return slug ? `/product/${slug}` : '/collections';
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Customer Reviews</h1>
          <p className="page-subtitle">
            View verified buyer reviews. Hide them from the storefront or delete permanently.
          </p>
        </div>
      </div>

      <div className="filter-bar reviews-filter-bar">
        <div className="search-box search-box--grow">
          <Search size={18} />
          <input
            type="text"
            placeholder="Search customer, product, order or comment…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="reviews-status-tabs" role="tablist" aria-label="Filter by status">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={statusFilter === status}
              className={`reviews-status-tab${statusFilter === status ? ' is-active' : ''}`}
              onClick={() => setStatusFilter(status)}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="card-table-wrapper admin-mobile-table-wrap">
        <div className="table-container">
          <table className="custom-table admin-mobile-table reviews-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Customer</th>
                <th>Rating</th>
                <th>Review</th>
                <th>Status</th>
                <th>Date</th>
                <th className="th-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem' }}>
                    Loading reviews…
                  </td>
                </tr>
              ) : reviews.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem' }}>
                    No reviews found. Customers can review after an order is marked Delivered.
                  </td>
                </tr>
              ) : (
                reviews.map((review) => (
                  <tr key={review._id}>
                    <td data-label="Product" data-span="full">
                      <div className="reviews-product-cell">
                        <strong>{review.productName || review.productSlug || '—'}</strong>
                        <span className="reviews-meta">Order {review.orderId || '—'}</span>
                        <Link
                          to={storePath(review)}
                          target="_blank"
                          rel="noreferrer"
                          className="reviews-store-link"
                        >
                          View on store <ExternalLink size={12} />
                        </Link>
                      </div>
                    </td>
                    <td data-label="Customer" data-span="full">
                      <div style={{ fontWeight: 600 }}>{review.customerName}</div>
                      <div className="reviews-meta">{review.customerEmail}</div>
                    </td>
                    <td data-label="Rating">
                      <Stars value={review.rating} />
                      <span className="reviews-rating-num">{review.rating}/5</span>
                    </td>
                    <td data-label="Review" data-span="full">
                      {review.title && <div className="reviews-title">{review.title}</div>}
                      <p className="reviews-comment">{review.comment}</p>
                    </td>
                    <td data-label="Status">
                      <span
                        className={`badge badge-${
                          review.status === 'Published' ? 'paid' : 'pending'
                        }`}
                      >
                        {review.status}
                      </span>
                    </td>
                    <td data-label="Date" className="reviews-date">
                      {review.createdAt
                        ? new Date(review.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : '—'}
                    </td>
                    <td className="td-actions mobile-actions" data-label="Actions">
                      <div className="reviews-actions">
                        <button
                          type="button"
                          className="btn btn-secondary reviews-action-btn"
                          onClick={() => handleToggleStatus(review)}
                          title={
                            review.status === 'Published'
                              ? 'Hide from storefront'
                              : 'Publish on storefront'
                          }
                        >
                          {review.status === 'Published' ? (
                            <>
                              <EyeOff size={14} /> Hide
                            </>
                          ) : (
                            <>
                              <Eye size={14} /> Publish
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary reviews-action-btn reviews-action-btn--danger"
                          onClick={() => handleDelete(review)}
                          title="Delete review"
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Reviews;
