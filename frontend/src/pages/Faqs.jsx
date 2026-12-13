import React, { useEffect, useState } from 'react';
import { Plus, Edit2, Trash2, Eye, EyeOff, ArrowUp, ArrowDown, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  fetchAdminFaqsApi,
  createFaqApi,
  updateFaqApi,
  reorderFaqsApi,
  deleteFaqApi,
} from '../services/api';
import Modal from '../components/Modal';
import { toast } from '../lib/toast';
import { confirmToast } from '../lib/confirmToast';
import '../styles/pages/Faqs.css';

const EMPTY_FORM = { question: '', answer: '', status: 'Published' };

const Faqs = () => {
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadFaqs = async () => {
    try {
      setLoading(true);
      const res = await fetchAdminFaqsApi();
      setFaqs(res.data || []);
    } catch (err) {
      const status = err?.response?.status;
      toast.error(
        err?.response?.data?.message ||
          (status === 404 || !err?.response
            ? 'FAQ service not reachable. The API server needs the latest backend (FAQ routes) deployed or running.'
            : 'Could not load FAQs.')
      );
      setFaqs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFaqs();
  }, []);

  const openModal = (faq = null) => {
    setEditing(faq);
    setForm(
      faq
        ? { question: faq.question, answer: faq.answer, status: faq.status || 'Published' }
        : EMPTY_FORM
    );
    setIsModalOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.question.trim() || !form.answer.trim()) {
      toast.error('Please fill in both the question and the answer.');
      return;
    }
    setSaving(true);
    try {
      if (editing) await updateFaqApi(editing._id, form);
      else await createFaqApi(form);
      toast.success(editing ? 'FAQ updated.' : 'FAQ added.');
      setIsModalOpen(false);
      loadFaqs();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not save FAQ.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (faq) => {
    const next = faq.status === 'Published' ? 'Hidden' : 'Published';
    try {
      await updateFaqApi(faq._id, { status: next });
      toast.success(next === 'Hidden' ? 'FAQ hidden from website.' : 'FAQ published on website.');
      loadFaqs();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not update FAQ.');
    }
  };

  const handleDelete = async (faq) => {
    if (!(await confirmToast(`Delete this FAQ?\n“${faq.question}”`))) return;
    try {
      await deleteFaqApi(faq._id);
      toast.success('FAQ deleted.');
      loadFaqs();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not delete FAQ.');
    }
  };

  const handleMove = async (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= faqs.length) return;
    const next = [...faqs];
    [next[index], next[target]] = [next[target], next[index]];
    setFaqs(next);
    try {
      await reorderFaqsApi(next.map((item) => item._id));
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not save order.');
      loadFaqs();
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Frequently Asked Questions</h1>
          <p className="page-subtitle">
            Edit the FAQs shown on the Contact and About pages. Changes go live immediately.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => openModal()}>
          <Plus size={18} /> Add FAQ
        </button>
      </div>

      <div className="faq-admin-list">
        {loading ? (
          <div className="faq-admin-empty">Loading FAQs…</div>
        ) : faqs.length === 0 ? (
          <div className="faq-admin-empty">No FAQs yet. Click “Add FAQ” to create one.</div>
        ) : (
          faqs.map((faq, index) => (
            <div
              key={faq._id}
              className={`faq-admin-item${faq.status === 'Hidden' ? ' is-hidden' : ''}`}
            >
              <div className="faq-admin-order">
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => handleMove(index, -1)}
                  disabled={index === 0}
                  title="Move up"
                >
                  <ArrowUp size={15} />
                </button>
                <span>{index + 1}</span>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => handleMove(index, 1)}
                  disabled={index === faqs.length - 1}
                  title="Move down"
                >
                  <ArrowDown size={15} />
                </button>
              </div>

              <div className="faq-admin-body">
                <div className="faq-admin-question">
                  {faq.question}
                  <span className={`badge badge-${faq.status === 'Published' ? 'paid' : 'pending'}`}>
                    {faq.status}
                  </span>
                </div>
                <p className="faq-admin-answer">{faq.answer}</p>
              </div>

              <div className="faq-admin-actions">
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => handleToggleStatus(faq)}
                  title={faq.status === 'Published' ? 'Hide from website' : 'Publish on website'}
                >
                  {faq.status === 'Published' ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
                <button type="button" className="btn-icon" onClick={() => openModal(faq)} title="Edit">
                  <Edit2 size={16} />
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  style={{ color: 'var(--status-cancelled)' }}
                  onClick={() => handleDelete(faq)}
                  title="Delete"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <p className="faq-admin-links">
        View on website: <Link to="/contact#faq-heading" target="_blank">Contact page <ExternalLink size={12} /></Link>
        {' · '}
        <Link to="/about" target="_blank">About page <ExternalLink size={12} /></Link>
      </p>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? 'Edit FAQ' : 'Add FAQ'}
      >
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Question</label>
            <input
              type="text"
              className="form-control"
              required
              maxLength={300}
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label>Answer</label>
            <textarea
              className="form-control"
              rows={6}
              required
              maxLength={3000}
              value={form.answer}
              onChange={(e) => setForm({ ...form, answer: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label>Visibility</label>
            <select
              className="form-control"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="Published">Published (shown on website)</option>
              <option value="Hidden">Hidden</option>
            </select>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save FAQ'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Faqs;
