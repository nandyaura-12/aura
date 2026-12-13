import {
  listFaqs,
  createFaqItem,
  updateFaqItem,
  deleteFaqItem,
  reorderFaqItems,
} from '../utils/faqStore.js';

const cleanBody = (body = {}) => ({
  question: String(body.question || '').trim(),
  answer: String(body.answer || '').trim(),
});

const fail = (res, error, fallbackStatus = 500) =>
  res.status(error.status || fallbackStatus).json({ message: error.message });

// @desc    Published FAQs for the storefront
// @route   GET /api/faqs
export const getPublicFaqs = async (req, res) => {
  try {
    const faqs = await listFaqs();
    res.set('Cache-Control', 'no-cache');
    res.json(
      faqs
        .filter((item) => item.status === 'Published')
        .map(({ _id, question, answer, sortOrder }) => ({ _id, question, answer, sortOrder }))
    );
  } catch (error) {
    fail(res, error);
  }
};

// @desc    All FAQs (admin). The default questions are created the first time only.
// @route   GET /api/faqs/all
export const getAllFaqs = async (req, res) => {
  try {
    const faqs = await listFaqs();
    res.set('Cache-Control', 'no-store');
    res.json(faqs);
  } catch (error) {
    fail(res, error);
  }
};

// @desc    Create FAQ
// @route   POST /api/faqs
export const createFaq = async (req, res) => {
  try {
    const { question, answer } = cleanBody(req.body);
    if (!question || !answer) {
      return res.status(400).json({ message: 'Question and answer are required.' });
    }
    const faq = await createFaqItem({ question, answer, status: req.body?.status });
    res.status(201).json(faq);
  } catch (error) {
    fail(res, error, 400);
  }
};

// @desc    Update FAQ (text and/or Published/Hidden status)
// @route   PUT /api/faqs/:id
export const updateFaq = async (req, res) => {
  try {
    const update = {};
    if (req.body?.question !== undefined || req.body?.answer !== undefined) {
      const { question, answer } = cleanBody(req.body);
      if (!question || !answer) {
        return res.status(400).json({ message: 'Question and answer are required.' });
      }
      update.question = question;
      update.answer = answer;
    }
    if (req.body?.status === 'Published' || req.body?.status === 'Hidden') {
      update.status = req.body.status;
    }
    if (!Object.keys(update).length) {
      return res.status(400).json({ message: 'Nothing to update.' });
    }
    const faq = await updateFaqItem(req.params.id, update);
    if (!faq) return res.status(404).json({ message: 'FAQ not found.' });
    res.json(faq);
  } catch (error) {
    fail(res, error, 400);
  }
};

// @desc    Save a new order. Body: { ids: [id, id, ...] }
// @route   PUT /api/faqs/reorder
export const reorderFaqs = async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    if (!ids.length) return res.status(400).json({ message: 'No FAQ order supplied.' });
    await reorderFaqItems(ids);
    res.json(await listFaqs());
  } catch (error) {
    fail(res, error, 400);
  }
};

// @desc    Delete FAQ
// @route   DELETE /api/faqs/:id
export const deleteFaq = async (req, res) => {
  try {
    const removed = await deleteFaqItem(req.params.id);
    if (!removed) return res.status(404).json({ message: 'FAQ not found.' });
    res.json({ message: 'FAQ deleted.' });
  } catch (error) {
    fail(res, error, 400);
  }
};
