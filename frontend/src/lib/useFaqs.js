import { useEffect, useState } from 'react';
import { fetchFaqsApi } from '../services/api';
import { FAQS } from '../data/seoConfig';

const CACHE_KEY = 'aura-faqs-cache-v1';

const readCache = () => {
  try {
    const value = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

const writeCache = (list) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
};

/**
 * FAQs managed from Admin → FAQs.
 * Shows the last saved list straight away (or the built-in defaults on a first visit), then
 * swaps in the live list from the API. Only if the API is unreachable do we keep what we have.
 * If every FAQ is hidden/deleted in admin the list is empty and the FAQ sections are not shown.
 */
export const useFaqs = () => {
  const [faqs, setFaqs] = useState(() => readCache() ?? FAQS);

  useEffect(() => {
    let cancelled = false;
    fetchFaqsApi()
      .then((res) => {
        if (cancelled || !Array.isArray(res.data)) return;
        const list = res.data
          .filter((item) => item?.question && item?.answer)
          .map(({ _id, question, answer }) => ({ id: _id, question, answer }));
        setFaqs(list);
        writeCache(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return faqs;
};

export default useFaqs;
