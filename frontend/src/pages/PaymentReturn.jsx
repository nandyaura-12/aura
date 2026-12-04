import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import { useCart } from '../context/CartContext';
import '../styles/pages/storefront.css';
import '../styles/pages/Checkout.css';

const MAX_ATTEMPTS = 15;
const RETRY_MS = 2000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PaymentReturn = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { completeCashfreePayment } = useCart();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const startedRef = useRef(false);
  const orderId = searchParams.get('order_id') || searchParams.get('orderId') || '';

  useEffect(() => {
    if (startedRef.current) return undefined;
    if (!orderId) {
      setError('Missing Cashfree order id. Return to cart and try again.');
      return undefined;
    }

    startedRef.current = true;
    let cancelled = false;

    const run = async () => {
      let lastMessage = 'Payment could not be verified.';

      for (let i = 1; i <= MAX_ATTEMPTS; i += 1) {
        if (cancelled) return;
        setAttempt(i);

        try {
          await completeCashfreePayment(orderId);
          if (!cancelled) navigate('/checkout/confirmation', { replace: true });
          return;
        } catch (err) {
          const status = err.response?.status;
          const message =
            err.response?.data?.message || err.message || 'Payment could not be verified.';
          lastMessage = message;

          // Cashfree often needs a few seconds after redirect before status is PAID.
          const pending =
            status === 402 ||
            /not completed|pending|not yet|processing/i.test(String(message));

          if (!pending || i === MAX_ATTEMPTS) {
            if (!cancelled) {
              startedRef.current = false;
              setError(lastMessage);
            }
            return;
          }
        }

        await sleep(RETRY_MS);
      }

      if (!cancelled) {
        startedRef.current = false;
        setError(lastMessage);
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [orderId, completeCashfreePayment, navigate]);

  return (
    <div className="storefront co-page">
      <StoreHeader />
      <main className="co-main">
        <div className="store-container">
          <section className="co-card co-empty">
            {error ? (
              <>
                <h2>Payment not confirmed</h2>
                <p>{error}</p>
                <p className="co-card-sub">
                  If money was deducted, wait a minute and open this page again, or contact support
                  with order id <strong>{orderId || '—'}</strong>.
                </p>
                <Link to="/checkout/payment" className="co-text-btn">
                  Try payment again
                </Link>
              </>
            ) : (
              <>
                <h2>Confirming Cashfree payment…</h2>
                <p>Please wait while we verify your payment with Cashfree.</p>
                {attempt > 0 && (
                  <p className="co-card-sub">
                    Checking payment status ({attempt}/{MAX_ATTEMPTS})…
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      </main>
      <StoreFooter />
    </div>
  );
};

export default PaymentReturn;
