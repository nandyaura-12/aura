import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { toast } from '../../lib/toast';
import {
  createReviewApi,
  fetchProductReviewsApi,
  fetchReviewEligibilityApi,
} from '../../services/api';
import { getStoredUser, USER_CHANGED_EVENT } from '../../data/userAuth';
import { loginPathWithRedirect } from '../../lib/requireStoreLogin';
import '../../styles/components/ProductReviews.css';

const Stars = ({ value = 0, size = 14 }) => (
  <span className="pr-stars" aria-hidden="true">
    {[1, 2, 3, 4, 5].map((n) => (
      <Star
        key={n}
        size={size}
        fill={n <= Math.round(value) ? '#b08d3e' : 'none'}
        stroke={n <= Math.round(value) ? 'none' : '#c4c0b4'}
      />
    ))}
  </span>
);

const ProductReviews = ({ productId, productPath, onStatsChange }) => {
  const [user, setUser] = useState(() => getStoredUser());
  const [reviews, setReviews] = useState([]);
  const [count, setCount] = useState(0);
  const [average, setAverage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [eligibility, setEligibility] = useState(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const refresh = () => setUser(getStoredUser());
    window.addEventListener(USER_CHANGED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(USER_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const loadReviews = async () => {
    if (!productId) return;
    setLoading(true);
    try {
      const res = await fetchProductReviewsApi(productId);
      const data = res.data || {};
      setReviews(data.reviews || []);
      setCount(Number(data.count) || 0);
      setAverage(Number(data.average) || 0);
      onStatsChange?.({
        count: Number(data.count) || 0,
        average: Number(data.average) || 0,
      });
    } catch {
      setReviews([]);
      setCount(0);
      setAverage(0);
      onStatsChange?.({ count: 0, average: 0 });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  useEffect(() => {
    if (!productId || !user?.email) {
      setEligibility(null);
      return undefined;
    }
    let cancelled = false;
    fetchReviewEligibilityApi(user.email, productId)
      .then((res) => {
        if (!cancelled) setEligibility(res.data || null);
      })
      .catch(() => {
        if (!cancelled) setEligibility({ eligible: false });
      });
    return () => {
      cancelled = true;
    };
  }, [productId, user?.email]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!user?.email) {
      toast.info('Sign in to write a review.');
      return;
    }
    setSubmitting(true);
    try {
      await createReviewApi({
        email: user.email,
        customerName: user.name || 'Customer',
        productId,
        rating,
        title,
        comment,
      });
      toast.success('Thank you — your review is published.');
      setTitle('');
      setComment('');
      setRating(5);
      setEligibility({ eligible: false, alreadyReviewed: true, reason: 'You already reviewed this piece.' });
      await loadReviews();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not save your review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="product-reviews" aria-labelledby="reviews-heading">
      <div className="product-reviews__head">
        <h2 id="reviews-heading" className="related-title-serif">
          Customer reviews
        </h2>
        {count > 0 ? (
          <p className="product-reviews__summary">
            <Stars value={average} size={16} />
            <strong>{average.toFixed(1)}</strong>
            <span>
              based on {count} verified review{count === 1 ? '' : 's'}
            </span>
          </p>
        ) : (
          <p className="product-reviews__summary">No reviews yet for this piece.</p>
        )}
      </div>

      {loading ? (
        <p className="product-lead-copy">Loading reviews…</p>
      ) : (
        <ul className="product-reviews__list">
          {reviews.map((review) => (
            <li key={review.id} className="product-reviews__item">
              <div className="product-reviews__item-top">
                <Stars value={review.rating} />
                <strong>{review.customerName}</strong>
                {review.verifiedPurchase && <em>Verified purchase</em>}
              </div>
              {review.title && <h3>{review.title}</h3>}
              <p>{review.comment}</p>
              <time dateTime={review.createdAt}>
                {new Date(review.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </time>
            </li>
          ))}
        </ul>
      )}

      <div className="product-reviews__write">
        <h3>Write a review</h3>
        {!user ? (
          <p className="product-lead-copy">
            Sign in to review — available after your order for this piece is{' '}
            <strong>Delivered</strong>.{' '}
            <Link to={loginPathWithRedirect(productPath || `/product/${productId}`)}>
              Sign in
            </Link>
          </p>
        ) : eligibility?.eligible ? (
          <form className="product-reviews__form" onSubmit={handleSubmit}>
            <p className="product-reviews__hint">
              Verified from delivered order <strong>{eligibility.orderId}</strong>
            </p>
            <fieldset className="product-reviews__rating">
              <legend>Your rating</legend>
              <div className="product-reviews__rating-row">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={n <= rating ? 'is-on' : ''}
                    aria-label={`${n} star${n > 1 ? 's' : ''}`}
                    onClick={() => setRating(n)}
                  >
                    <Star size={22} fill={n <= rating ? '#b08d3e' : 'none'} stroke="#b08d3e" />
                  </button>
                ))}
              </div>
            </fieldset>
            <label>
              <span>Title (optional)</span>
              <input
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Short summary"
              />
            </label>
            <label>
              <span>Your review</span>
              <textarea
                rows={4}
                required
                minLength={10}
                maxLength={2000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="How does the piece look and feel?"
              />
            </label>
            <button type="submit" className="product-reviews__submit" disabled={submitting}>
              {submitting ? 'Publishing…' : 'Publish review'}
            </button>
          </form>
        ) : (
          <p className="product-lead-copy">
            {eligibility?.reason ||
              'Reviews open after your order for this piece is marked Delivered.'}
          </p>
        )}
      </div>
    </section>
  );
};

export default ProductReviews;
