import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  fetchCategories,
  createCategoryApi,
  updateCategoryApi,
  deleteCategoryApi,
  uploadImageApi,
  notifyCategoriesChanged,
  mediaUrl,
} from '../services/api';
import Modal from '../components/Modal';
import { toast } from '../lib/toast';
import { confirmToast } from '../lib/confirmToast';
import { Plus, Edit2, Trash2, Upload, Eye, EyeOff, Search, ChevronDown } from 'lucide-react';
import {
  DEFAULT_MENU_NAMES,
  resolveCategoryMenuName,
} from '../data/shopCategories';
import '../styles/pages/Categories.css';

const emptyForm = {
  name: '',
  description: '',
  image: '',
  menuName: 'Shop by Category',
  status: 'Active',
};

const Categories = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [menuFilter, setMenuFilter] = useState(() => searchParams.get('menu') || 'all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [viewingCategory, setViewingCategory] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [menuSelectOpen, setMenuSelectOpen] = useState(false);
  const [statusSelectOpen, setStatusSelectOpen] = useState(false);
  const imageInputRef = useRef(null);
  const menuSelectRef = useRef(null);
  const statusSelectRef = useRef(null);

  useEffect(() => {
    setSearch(searchParams.get('q') || '');
    setMenuFilter(searchParams.get('menu') || 'all');
  }, [searchParams]);

  const syncParams = (nextSearch, nextMenu) => {
    const next = new URLSearchParams(searchParams);
    if (nextSearch.trim()) next.set('q', nextSearch.trim());
    else next.delete('q');
    if (nextMenu && nextMenu !== 'all') next.set('menu', nextMenu);
    else next.delete('menu');
    setSearchParams(next, { replace: true });
  };

  const updateSearch = (value) => {
    setSearch(value);
    syncParams(value, menuFilter);
  };

  const updateMenuFilter = (value) => {
    setMenuFilter(value);
    syncParams(search, value);
  };

  const menuOptions = useMemo(() => {
    const names = new Set(DEFAULT_MENU_NAMES);
    categories.forEach((cat) => names.add(resolveCategoryMenuName(cat)));
    // Drop blank / invisible labels so filter chips never render empty.
    return Array.from(names).filter((name) => String(name || '').trim().length > 0);
  }, [categories]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter((cat) => {
      const menu = resolveCategoryMenuName(cat);
      if (menuFilter !== 'all' && menu !== menuFilter) return false;
      if (!q) return true;
      return (
        String(cat.name || '').toLowerCase().includes(q) ||
        String(cat.description || '').toLowerCase().includes(q) ||
        menu.toLowerCase().includes(q)
      );
    });
  }, [categories, search, menuFilter]);

  const groupedCategories = useMemo(() => {
    const order = [];
    const map = new Map();
    filteredCategories.forEach((cat) => {
      const menu = resolveCategoryMenuName(cat);
      if (!map.has(menu)) {
        map.set(menu, []);
        order.push(menu);
      }
      map.get(menu).push(cat);
    });
    return order.map((menuName) => ({
      menuName,
      categories: map.get(menuName),
    }));
  }, [filteredCategories]);

  const loadCategories = async () => {
    try {
      setLoading(true);
      const res = await fetchCategories();
      setCategories(res.data || []);
    } catch (err) {
      console.error('Error fetching categories:', err);
      toast.error('Could not load categories.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  useEffect(() => {
    if (!menuSelectOpen && !statusSelectOpen) return;
    const onPointerDown = (e) => {
      if (menuSelectOpen && !menuSelectRef.current?.contains(e.target)) {
        setMenuSelectOpen(false);
      }
      if (statusSelectOpen && !statusSelectRef.current?.contains(e.target)) {
        setStatusSelectOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setMenuSelectOpen(false);
      setStatusSelectOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuSelectOpen, statusSelectOpen]);

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingCategory(null);
    setFormData(emptyForm);
    setSaving(false);
    setMenuSelectOpen(false);
    setStatusSelectOpen(false);
  };

  const handleOpenModal = (category = null) => {
    if (category) {
      setEditingCategory(category);
      setFormData({
        name: category.name || '',
        description: category.description || '',
        image: category.image || '',
        menuName: resolveCategoryMenuName(category),
        status: category.status || 'Active',
      });
    } else {
      setEditingCategory(null);
      setFormData({
        ...emptyForm,
        menuName: menuFilter !== 'all' ? menuFilter : 'Shop by Category',
      });
    }
    setIsModalOpen(true);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadImageApi(file);
      setFormData((prev) => ({ ...prev, image: res.data.url }));
      toast.success('Category image uploaded');
    } catch (err) {
      toast.error('Upload failed: ' + (err.response?.data?.message || err.message));
    } finally {
      e.target.value = '';
    }
  };

  const handleRemoveImage = () => {
    setFormData((prev) => ({ ...prev, image: '' }));
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = String(formData.name || '').trim();
    if (!name) {
      toast.error('Enter a category name.');
      return;
    }

    const payload = {
      ...formData,
      name,
      description: String(formData.description || '').trim(),
      menuName: String(formData.menuName || '').trim() || 'Shop by Category',
      status: formData.status === 'Inactive' ? 'Inactive' : 'Active',
    };

    try {
      setSaving(true);
      if (editingCategory) {
        await updateCategoryApi(editingCategory._id, payload);
        toast.success('Category updated successfully');
        closeModal();
      } else {
        await createCategoryApi(payload);
        toast.success(`"${name}" added — it will show on the website navbar.`);
        setFormData({
          ...emptyForm,
          menuName: payload.menuName,
        });
        setEditingCategory(null);
      }
      await loadCategories();
      notifyCategoriesChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Error saving category');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (cat) => {
    const next = cat.status === 'Inactive' ? 'Active' : 'Inactive';
    try {
      await updateCategoryApi(cat._id, { status: next });
      toast.success(
        next === 'Inactive'
          ? `"${cat.name}" hidden from website navbar.`
          : `"${cat.name}" shown on website navbar.`
      );
      await loadCategories();
      notifyCategoriesChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update status.');
    }
  };

  const handleDelete = async (cat) => {
    if (
      !(await confirmToast(
        `Delete category "${cat.name}"?\nIt will be removed from the website navbar.`
      ))
    ) {
      return;
    }
    try {
      await deleteCategoryApi(cat._id);
      toast.success('Category deleted');
      loadCategories();
      notifyCategoriesChanged();
    } catch (err) {
      toast.error('Error deleting category: ' + (err.response?.data?.message || err.message));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Categories</h1>
          <p className="page-subtitle">
            Add, edit or delete categories for the homepage navbar — under{' '}
            <strong>Shop by Category</strong> or <strong>Shop by Occasion</strong>.
            Active categories appear on the live website.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => handleOpenModal()}>
          <Plus size={18} /> Add Category
        </button>
      </div>

      <div className="filter-bar categories-filter-bar">
        <div className="search-box search-box--grow">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search categories or menu name…"
            value={search}
            onChange={(e) => updateSearch(e.target.value)}
            aria-label="Search categories"
          />
        </div>
        <div className="categories-menu-chips" role="tablist" aria-label="Filter by menu">
          <button
            type="button"
            className={`categories-menu-chip${menuFilter === 'all' ? ' is-active' : ''}`}
            onClick={() => updateMenuFilter('all')}
          >
            All ({categories.length})
          </button>
          {menuOptions.map((menu) => {
            const count = categories.filter((c) => resolveCategoryMenuName(c) === menu).length;
            return (
              <button
                key={menu}
                type="button"
                className={`categories-menu-chip${menuFilter === menu ? ' is-active' : ''}`}
                onClick={() => updateMenuFilter(menu)}
              >
                {menu} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {loading && <p className="categories-empty">Loading categories…</p>}

      {!loading &&
        groupedCategories.map((section) => (
          <section key={section.menuName} className="categories-section">
            <div className="categories-section__head">
              <h2>{section.menuName}</h2>
              <p>
                {section.menuName === 'Shop by Category'
                  ? 'Shown under Collections → Shop by Category on the website.'
                  : section.menuName === 'Shop by Occasion'
                    ? 'Shown under Collections → Shop by Occasion on the website.'
                    : `Shown as a menu section named “${section.menuName}” on the website.`}
              </p>
            </div>
            <div className="categories-grid">
              {section.categories.map((cat) => {
                const inactive = cat.status === 'Inactive';
                return (
                  <div
                    key={cat._id}
                    className={`stat-card category-admin-card${inactive ? ' is-inactive' : ''}`}
                  >
                    <button
                      type="button"
                      className="category-admin-card__media"
                      onClick={() => setViewingCategory(cat)}
                      aria-label={`Preview ${cat.name}`}
                    >
                      {cat.image ? (
                        <img
                          src={mediaUrl(cat.image) || ''}
                          alt=""
                          className="category-admin-card__image"
                        />
                      ) : (
                        <div className="category-admin-card__image category-admin-card__image--empty">
                          No image
                        </div>
                      )}
                    </button>
                    <div className="category-admin-card__header">
                      <h3 className="category-admin-card__title">{cat.name}</h3>
                      <span
                        className={`badge badge-${String(cat.status || 'active').toLowerCase()}`}
                      >
                        {cat.status || 'Active'}
                      </span>
                    </div>
                    <p className="category-admin-card__group">{resolveCategoryMenuName(cat)}</p>
                    <p className="category-admin-card__desc">
                      {cat.description || 'No description provided'}
                    </p>
                    <div className="category-admin-card__footer">
                      <span className="category-admin-card__count">
                        {cat.productCount || 0} Products
                      </span>
                      <div className="category-admin-card__actions">
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => handleToggleStatus(cat)}
                          aria-label={inactive ? `Show ${cat.name}` : `Hide ${cat.name}`}
                          title={inactive ? 'Show on website' : 'Hide from website'}
                        >
                          {inactive ? <Eye size={16} /> : <EyeOff size={16} />}
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => handleOpenModal(cat)}
                          aria-label={`Edit ${cat.name}`}
                          title="Edit"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon btn-icon--danger"
                          onClick={() => handleDelete(cat)}
                          aria-label={`Delete ${cat.name}`}
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}

      {!loading && categories.length === 0 && (
        <p className="categories-empty">
          No categories yet. Click <strong>Add Category</strong> to create one for the navbar.
        </p>
      )}
      {!loading && categories.length > 0 && filteredCategories.length === 0 && (
        <p className="categories-empty">
          No categories matched
          {search.trim() ? ` “${search.trim()}”` : ''}
          {menuFilter !== 'all' ? ` in “${menuFilter}”` : ''}.
        </p>
      )}

      <Modal
        isOpen={!!viewingCategory}
        onClose={() => setViewingCategory(null)}
        title="Category Preview"
      >
        {viewingCategory && (
          <div className="category-view">
            {viewingCategory.image ? (
              <img
                src={mediaUrl(viewingCategory.image)}
                alt={viewingCategory.name}
                className="category-view__image"
              />
            ) : (
              <div className="category-view__image category-view__image--empty">No image</div>
            )}
            <div className="category-view__body">
              <div className="category-view__header">
                <h3 className="category-view__name">{viewingCategory.name}</h3>
                <span
                  className={`badge badge-${String(viewingCategory.status || 'active').toLowerCase()}`}
                >
                  {viewingCategory.status || 'Active'}
                </span>
              </div>
              <p className="category-view__group">{resolveCategoryMenuName(viewingCategory)}</p>
              <p className="category-view__desc">
                {viewingCategory.description || 'No description provided.'}
              </p>
              <p className="category-view__count">
                {viewingCategory.productCount || 0} Products
              </p>
              <div className="category-view__actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setViewingCategory(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const cat = viewingCategory;
                    setViewingCategory(null);
                    handleOpenModal(cat);
                  }}
                >
                  <Edit2 size={16} /> Edit Category
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingCategory ? 'Edit Category' : 'Add Category'}
      >
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="category-name">
              Category Name <span className="required-star">*</span>
            </label>
            <input
              id="category-name"
              type="text"
              className="form-control"
              required
              autoFocus
              placeholder="e.g. Rings, Anklets, Temple Sets"
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
            />
            <p className="form-hint">This name appears in the website navbar. Duplicates are not allowed.</p>
          </div>

          <div className="form-group">
            <label>Navbar menu</label>
            <div className="theme-select" ref={menuSelectRef}>
              <button
                type="button"
                className={`theme-select__trigger${menuSelectOpen ? ' is-open' : ''}`}
                aria-haspopup="listbox"
                aria-expanded={menuSelectOpen}
                onClick={() => {
                  setMenuSelectOpen((open) => !open);
                  setStatusSelectOpen(false);
                }}
              >
                <span>{formData.menuName || 'Shop by Category'}</span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>
              {menuSelectOpen && (
                <ul className="theme-select__menu" role="listbox" aria-label="Navbar menu">
                  {menuOptions.map((menu) => {
                    const active = formData.menuName === menu;
                    return (
                      <li key={menu} role="option" aria-selected={active}>
                        <button
                          type="button"
                          className={`theme-select__option${active ? ' is-active' : ''}`}
                          onClick={() => {
                            setFormData((prev) => ({ ...prev, menuName: menu }));
                            setMenuSelectOpen(false);
                          }}
                        >
                          {menu}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <input
              type="text"
              className="form-control categories-menu-custom"
              placeholder="Or type a new menu name…"
              value={menuOptions.includes(formData.menuName) ? '' : formData.menuName}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  menuName: e.target.value || 'Shop by Category',
                }))
              }
              aria-label="Custom navbar menu name"
            />
            <p className="form-hint">
              Choose <strong>Shop by Category</strong> or <strong>Shop by Occasion</strong>, or
              type a new menu name below the list.
            </p>
          </div>

          <div className="form-group">
            <label>Status</label>
            <div className="theme-select" ref={statusSelectRef}>
              <button
                type="button"
                className={`theme-select__trigger${statusSelectOpen ? ' is-open' : ''}`}
                aria-haspopup="listbox"
                aria-expanded={statusSelectOpen}
                onClick={() => {
                  setStatusSelectOpen((open) => !open);
                  setMenuSelectOpen(false);
                }}
              >
                <span>
                  {formData.status === 'Inactive'
                    ? 'Inactive — hide from website'
                    : 'Active — show on website'}
                </span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>
              {statusSelectOpen && (
                <ul className="theme-select__menu" role="listbox" aria-label="Status">
                  {[
                    { value: 'Active', label: 'Active — show on website' },
                    { value: 'Inactive', label: 'Inactive — hide from website' },
                  ].map((item) => {
                    const active = formData.status === item.value;
                    return (
                      <li key={item.value} role="option" aria-selected={active}>
                        <button
                          type="button"
                          className={`theme-select__option${active ? ' is-active' : ''}`}
                          onClick={() => {
                            setFormData((prev) => ({ ...prev, status: item.value }));
                            setStatusSelectOpen(false);
                          }}
                        >
                          {item.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="category-description">Description (optional)</label>
            <textarea
              id="category-description"
              className="form-control"
              rows="3"
              placeholder="Short description for this category"
              value={formData.description}
              onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>

          <div className="form-group">
            <label>Category Image (optional)</label>
            <div
              className="upload-dropzone"
              onClick={() => imageInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') imageInputRef.current?.click();
              }}
              role="button"
              tabIndex={0}
            >
              <Upload size={20} className="upload-dropzone__icon" />
              <div>
                {formData.image
                  ? 'Click to replace category banner'
                  : 'Click to upload category banner'}
              </div>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="sr-only-file"
                onChange={handleImageUpload}
              />
            </div>
            {formData.image && (
              <div className="category-form-preview-wrap">
                <img
                  src={mediaUrl(formData.image) || formData.image}
                  alt="preview"
                  className="category-form-preview"
                />
                <div className="category-form-preview-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={saving}
                  >
                    <Upload size={14} /> Change Image
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm category-form-preview-remove"
                    onClick={handleRemoveImage}
                    disabled={saving}
                  >
                    <Trash2 size={14} /> Remove Image
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={closeModal} disabled={saving}>
              {editingCategory ? 'Cancel' : 'Done'}
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving
                ? 'Saving…'
                : editingCategory
                  ? 'Save Changes'
                  : 'Save & Add Another'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Categories;
