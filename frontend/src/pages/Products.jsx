import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  fetchProducts,
  createProductApi,
  updateProductApi,
  deleteProductApi,
  fetchCategories,
  createCategoryApi,
  notifyCategoriesChanged,
  uploadImageApi,
  mediaUrl,
} from '../services/api';
import Modal from '../components/Modal';
import { toast } from '../lib/toast';
import { confirmToast } from '../lib/confirmToast';
import { Plus, Edit2, Trash2, Search, Upload, ChevronDown, Eye } from 'lucide-react';
import {
  DEFAULT_MENU_NAMES,
  resolveCategoryMenuName,
  productBelongsToCategory,
} from '../data/shopCategories';
import { formatInr } from '../data/catalog';
import '../styles/pages/Products.css';

const SPECIAL_COLLECTIONS = [
  { id: 'just-arrived', label: 'Just Arrived' },
  { id: 'best-sellers', label: 'Best Sellers' },
];

const JUST_ARRIVED_DAYS = 30;

const categoryLabel = (category, filter = '') => {
  if (filter === 'just-arrived') return 'Just Arrived';
  if (filter === 'best-sellers') return 'Best Sellers';
  return category === 'All' ? 'All Collections' : category;
};

const applySpecialFilter = (list, filter) => {
  if (filter === 'best-sellers') {
    return list.filter((product) => Boolean(product.isFeatured));
  }
  if (filter === 'just-arrived') {
    const byNewest = [...list].sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
    const cutoff = Date.now() - JUST_ARRIVED_DAYS * 24 * 60 * 60 * 1000;
    const recent = byNewest.filter((product) => {
      const created = new Date(product.createdAt || 0).getTime();
      return Number.isFinite(created) && created >= cutoff;
    });
    return recent.length > 0 ? recent : byNewest.slice(0, 20);
  }
  return list;
};

const RING_TYPES = [
  'Temple Ring',
  'Cocktail Ring',
  'Statement Ring',
  'Stackable Ring',
  'Bridal Ring',
  'Toe Ring',
  'Adjustable Ring',
  'Other',
];

const isRingsCategory = (category) => String(category || '').toLowerCase() === 'rings';

const Products = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryParam = searchParams.get('category') || 'All';
  const filterParam = searchParams.get('filter') || '';
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState(
    filterParam ? 'All' : categoryParam
  );
  const [collectionFilter, setCollectionFilter] = useState(filterParam);

  useEffect(() => {
    setSearch(searchParams.get('q') || '');
  }, [searchParams]);

  const updateSearch = (value) => {
    setSearch(value);
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set('q', value.trim());
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [formCategoryOpen, setFormCategoryOpen] = useState(false);
  const [formRingTypeOpen, setFormRingTypeOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const categoryMenuRef = useRef(null);
  const formCategoryRef = useRef(null);
  const formRingTypeRef = useRef(null);

  // Sidebar / dropdown: ?category=… or ?filter=just-arrived|best-sellers
  useEffect(() => {
    const nextFilter = searchParams.get('filter') || '';
    const nextCategory = searchParams.get('category') || 'All';
    setCollectionFilter(nextFilter);
    setSelectedCategory(nextFilter ? 'All' : nextCategory);
  }, [searchParams]);

  const selectCollection = (value) => {
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    if (value === 'just-arrived' || value === 'best-sellers') {
      next.delete('category');
      next.set('filter', value);
      setCollectionFilter(value);
      setSelectedCategory('All');
    } else {
      next.delete('filter');
      if (value === 'All') next.delete('category');
      else next.set('category', value);
      setCollectionFilter('');
      setSelectedCategory(value);
    }
    setSearchParams(next, { replace: true });
    setCategoryMenuOpen(false);
  };

  useEffect(() => {
    if (!categoryMenuOpen && !formCategoryOpen && !formRingTypeOpen) return;
    const onPointerDown = (e) => {
      if (categoryMenuOpen && !categoryMenuRef.current?.contains(e.target)) {
        setCategoryMenuOpen(false);
      }
      if (formCategoryOpen && !formCategoryRef.current?.contains(e.target)) {
        setFormCategoryOpen(false);
      }
      if (formRingTypeOpen && !formRingTypeRef.current?.contains(e.target)) {
        setFormRingTypeOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setCategoryMenuOpen(false);
      setFormCategoryOpen(false);
      setFormRingTypeOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [categoryMenuOpen, formCategoryOpen, formRingTypeOpen]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [viewingProduct, setViewingProduct] = useState(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [newCategory, setNewCategory] = useState({
    name: '',
    menuName: 'Shop by Category',
  });

  const existingMenuNames = Array.from(
    new Set([
      ...DEFAULT_MENU_NAMES,
      ...categories.map((cat) => resolveCategoryMenuName(cat)),
    ])
  );

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: '',
    price: '',
    discountPrice: '',
    stock: '',
    sku: '',
    purity: '',
    weightGrams: '',
    makingCharge: '',
    ringType: '',
    images: [],
    offerTag: '',
    isFeatured: false,
    status: 'Active',
    lookProductIds: '',
  });

  const formIsRings = isRingsCategory(formData.category);

  const applyCategoryToForm = (categoryName) => {
    const rings = isRingsCategory(categoryName);
    setFormData((prev) => ({
      ...prev,
      category: categoryName,
      purity: '',
      weightGrams: '',
      ringType: rings ? prev.ringType : '',
    }));
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const categoryForApi = collectionFilter ? 'All' : selectedCategory;
      const [prodRes, catRes] = await Promise.allSettled([
        fetchProducts(search, categoryForApi),
        fetchCategories(),
      ]);

      if (prodRes.status === 'fulfilled') {
        setProducts(applySpecialFilter(prodRes.value.data || [], collectionFilter));
      }
      if (catRes.status === 'fulfilled') setCategories(catRes.value.data);
    } catch (err) {
      console.error('Error fetching products:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [search, selectedCategory, collectionFilter]);

  const handleOpenModal = (product = null) => {
    if (product) {
      setEditingProduct(product);
      setFormData({
        name: product.name,
        description: product.description,
        category:
          categories.find((item) => productBelongsToCategory(product.category, item))?.name ||
          product.category,
        price: product.price,
        discountPrice: product.discountPrice || '',
        stock: product.stock,
        sku: product.sku || '',
        purity: '',
        weightGrams: '',
        makingCharge: product.makingCharge || '',
        ringType: product.ringType || '',
        images: product.images || [],
        offerTag: product.offerTag || '',
        isFeatured: Boolean(product.isFeatured),
        status: product.status || 'Active',
        lookProductIds: (product.lookProductIds || []).join(', '),
      });
    } else {
      setEditingProduct(null);
      const defaultCategory = categories[0]?.name || 'Necklace Sets';
      setFormData({
        name: '',
        description: '',
        category: defaultCategory,
        price: '',
        discountPrice: '',
        stock: '1',
        sku: `SKU-AQ-${Math.floor(1000 + Math.random() * 9000)}`,
        purity: '',
        weightGrams: '',
        makingCharge: '',
        ringType: '',
        images: [],
        offerTag: '',
        isFeatured: false,
        status: 'Active',
        lookProductIds: '',
      });
    }
    setShowNewCategory(false);
    setNewCategory({ name: '', menuName: 'Shop by Category' });
    setFormCategoryOpen(false);
    setFormRingTypeOpen(false);
    setIsModalOpen(true);
  };

  const closeProductModal = () => {
    setIsModalOpen(false);
    setFormCategoryOpen(false);
    setFormRingTypeOpen(false);
  };

  const handleCreateCategoryInline = async () => {
    const name = String(newCategory.name || '').trim();
    if (!name) {
      toast.error('Category name is required.');
      return;
    }
    try {
      setCreatingCategory(true);
      const res = await createCategoryApi({
        name,
        menuName: String(newCategory.menuName || '').trim() || 'Shop by Category',
      });
      const created = res.data;
      setCategories((prev) => {
        const next = [created, ...prev.filter((c) => c._id !== created._id)];
        return next;
      });
      applyCategoryToForm(created.name);
      setShowNewCategory(false);
      setNewCategory({ name: '', menuName: 'Shop by Category' });
      notifyCategoriesChanged();
      toast.success(`Category "${created.name}" added`);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not add category');
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      setUploadingImage(true);
      const res = await uploadImageApi(file);
      const imageUrl = res.data.url;
      setFormData((prev) => ({
        ...prev,
        images: [...prev.images, imageUrl],
      }));
      toast.success('Image uploaded successfully');
    } catch (err) {
      toast.error('Image upload failed: ' + (err.response?.data?.message || err.message));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const rings = isRingsCategory(formData.category);
    if (rings && !String(formData.ringType || '').trim()) {
      toast.error('Please select a Ring Type.');
      return;
    }
    const lookIds = String(formData.lookProductIds || '')
      .split(/[,;\s]+/)
      .map((id) => id.trim())
      .filter(Boolean);
    const { lookProductIds: _lookRaw, ...formRest } = formData;
    const payload = {
      ...formRest,
      purity: '',
      weightGrams: '',
      ringType: rings ? formData.ringType : '',
      isFeatured: Boolean(formData.isFeatured),
      lookProductIds: lookIds,
    };
    try {
      if (editingProduct) {
        await updateProductApi(editingProduct._id, payload);
      } else {
        await createProductApi(payload);
      }
      closeProductModal();
      toast.success(editingProduct ? 'Antique piece updated successfully' : 'Antique piece added successfully');
      loadData();
    } catch (err) {
      toast.error('Error saving antique item: ' + (err.response?.data?.message || err.message));
    }
  };

  const handleDelete = async (id) => {
    if (!(await confirmToast('Remove this antique piece from catalogue?'))) return;
    try {
      await deleteProductApi(id);
      toast.success('Antique piece deleted');
      loadData();
    } catch (err) {
      toast.error('Error deleting product: ' + (err.response?.data?.message || err.message));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Antique Jewellery Catalogue</h1>
          <p className="page-subtitle">Manage Necklace Sets, Earrings, Pendant Sets, Bangles &amp; Rings</p>
        </div>
        <button className="btn btn-primary" onClick={() => handleOpenModal()}>
          <Plus size={18} /> Add Antique Piece
        </button>
      </div>

      <div className="filter-bar">
        <div className="search-box search-box--grow">
          <Search size={18} />
          <input
            type="text"
            placeholder="Search name, finish, SKU…"
            value={search}
            onChange={(e) => updateSearch(e.target.value)}
          />
        </div>

        <div className="category-dropdown" ref={categoryMenuRef}>
          <button
            type="button"
            className={`category-dropdown__trigger${categoryMenuOpen ? ' is-open' : ''}`}
            aria-haspopup="listbox"
            aria-expanded={categoryMenuOpen}
            onClick={() => setCategoryMenuOpen((open) => !open)}
          >
            <span>{categoryLabel(selectedCategory, collectionFilter)}</span>
            <ChevronDown size={15} aria-hidden />
          </button>
          {categoryMenuOpen && (
            <ul className="category-dropdown__menu" role="listbox" aria-label="Filter by collection">
              <li role="option" aria-selected={!collectionFilter && selectedCategory === 'All'}>
                <button
                  type="button"
                  className={`category-dropdown__option${!collectionFilter && selectedCategory === 'All' ? ' is-active' : ''}`}
                  onClick={() => selectCollection('All')}
                >
                  All Collections
                </button>
              </li>
              {SPECIAL_COLLECTIONS.map((item) => (
                <li
                  key={item.id}
                  role="option"
                  aria-selected={collectionFilter === item.id}
                >
                  <button
                    type="button"
                    className={`category-dropdown__option${collectionFilter === item.id ? ' is-active' : ''}`}
                    onClick={() => selectCollection(item.id)}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
              {categories.map((cat) => (
                <li
                  key={cat._id || cat.name}
                  role="option"
                  aria-selected={!collectionFilter && selectedCategory === cat.name}
                >
                  <button
                    type="button"
                    className={`category-dropdown__option${!collectionFilter && selectedCategory === cat.name ? ' is-active' : ''}`}
                    onClick={() => selectCollection(cat.name)}
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card-table-wrapper admin-mobile-table-wrap products-table-wrap">
        <div className="table-container">
          <table className="custom-table admin-mobile-table products-table">
            <colgroup>
              <col className="col-piece" />
              <col className="col-category" />
              <col className="col-ring" />
              <col className="col-price" />
              <col className="col-stock" />
              <col className="col-status" />
              <col className="col-actions" />
            </colgroup>
            <thead>
              <tr>
                <th>Antique Piece</th>
                <th className="th-category">Category</th>
                <th className="th-ring">Ring Type</th>
                <th className="th-price">Price</th>
                <th className="th-stock">Stock</th>
                <th className="th-status">Status</th>
                <th className="th-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.length > 0 ? (
                products.map((product) => (
                  <tr key={product._id}>
                    <td data-label="Piece" data-span="full" data-hide-label>
                      <div className="product-cell">
                        <img
                          src={mediaUrl(product.images[0]) || ''}
                          alt={product.name}
                          className="product-cell__thumb"
                        />
                        <div>
                          <div className="product-cell__name">{product.name}</div>
                          <div className="product-cell__sku">
                            SKU: <span className="product-cell__sku-code">{product.sku}</span>
                          </div>
                          {product.offerTag && (
                            <span className="badge badge-gold product-cell__offer">
                              🏷️ {product.offerTag}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="td-category" data-label="Category">{product.category}</td>
                    <td className="td-ring" data-label="Ring Type">
                      {isRingsCategory(product.category) && product.ringType ? (
                        <span className="badge badge-gold">{product.ringType}</span>
                      ) : (
                        <span className="td-ring-empty" aria-hidden="true">
                          —
                        </span>
                      )}
                    </td>
                    <td className="td-price" data-label="Price">
                      {product.discountPrice > 0 && product.discountPrice < product.price ? (
                        <>
                          <span className="product-price">
                            ₹{product.discountPrice?.toLocaleString('en-IN')}
                          </span>
                          <div className="product-price--strike">
                            ₹{product.price?.toLocaleString('en-IN')}
                          </div>
                        </>
                      ) : (
                        <span className="product-price">
                          ₹{product.price?.toLocaleString('en-IN')}
                        </span>
                      )}
                    </td>
                    <td className="td-stock" data-label="Stock">{product.stock} pcs</td>
                    <td className="td-status" data-label="Status">
                      <span className={`badge badge-${product.status.toLowerCase().replace(/\s+/g, '-')}`}>
                        {product.status}
                      </span>
                    </td>
                    <td className="td-actions mobile-actions" data-label="Actions">
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => setViewingProduct(product)}
                        aria-label={`View ${product.name}`}
                        title="View"
                      >
                        <Eye size={16} />
                      </button>
                      <button type="button" className="btn-icon" onClick={() => handleOpenModal(product)} aria-label="Edit" title="Edit">
                        <Edit2 size={16} />
                      </button>
                      <button type="button" className="btn-icon btn-icon--danger" onClick={() => handleDelete(product._id)} aria-label="Delete" title="Delete">
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="td-empty">
                    {loading ? 'Loading antique catalogue...' : 'No antique pieces found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={!!viewingProduct}
        onClose={() => setViewingProduct(null)}
        title="Product Preview"
      >
        {viewingProduct && (
          <div className="product-view">
            <div className="product-view__media">
              {viewingProduct.images?.[0] ? (
                <img
                  src={mediaUrl(viewingProduct.images[0])}
                  alt={viewingProduct.name}
                  className="product-view__image"
                />
              ) : (
                <div className="product-view__image product-view__image--empty">No image</div>
              )}
              {viewingProduct.images?.length > 1 && (
                <div className="product-view__thumbs">
                  {viewingProduct.images.slice(0, 4).map((img, idx) => (
                    <img key={`${img}-${idx}`} src={mediaUrl(img)} alt="" />
                  ))}
                </div>
              )}
            </div>

            <div className="product-view__body">
              <p className="product-view__sku">SKU: {viewingProduct.sku || '—'}</p>
              <h3 className="product-view__name">{viewingProduct.name}</h3>
              {viewingProduct.offerTag && (
                <span className="badge badge-gold product-view__tag">{viewingProduct.offerTag}</span>
              )}
              <p className="product-view__desc">
                {viewingProduct.description || 'No description added.'}
              </p>

              <div className="product-view__grid">
                <div>
                  <span className="product-view__label">Category</span>
                  <strong>{viewingProduct.category || '—'}</strong>
                </div>
                <div>
                  <span className="product-view__label">Ring Type</span>
                  <strong>
                    {isRingsCategory(viewingProduct.category) && viewingProduct.ringType
                      ? viewingProduct.ringType
                      : '—'}
                  </strong>
                </div>
                <div>
                  <span className="product-view__label">Price</span>
                  <strong className="product-view__price">
                    {viewingProduct.discountPrice > 0 &&
                    viewingProduct.discountPrice < viewingProduct.price ? (
                      <>
                        {formatInr(viewingProduct.discountPrice)}{' '}
                        <span className="product-price--strike">
                          {formatInr(viewingProduct.price)}
                        </span>
                      </>
                    ) : (
                      formatInr(viewingProduct.price)
                    )}
                  </strong>
                </div>
                <div>
                  <span className="product-view__label">Stock</span>
                  <strong>{viewingProduct.stock} pcs</strong>
                </div>
                <div>
                  <span className="product-view__label">Status</span>
                  <strong>
                    <span
                      className={`badge badge-${String(viewingProduct.status || '')
                        .toLowerCase()
                        .replace(/\s+/g, '-')}`}
                    >
                      {viewingProduct.status}
                    </span>
                  </strong>
                </div>
              </div>

              <div className="product-view__actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setViewingProduct(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const product = viewingProduct;
                    setViewingProduct(null);
                    handleOpenModal(product);
                  }}
                >
                  <Edit2 size={16} /> Edit Piece
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={isModalOpen}
        onClose={closeProductModal}
        title={editingProduct ? 'Edit Antique Piece' : 'Add New Antique Piece'}
      >
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Item Name</label>
            <input
              type="text"
              className="form-control"
              required
              placeholder="e.g. Floral Ruby Bangle"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Collection / Category</label>
              <div className="theme-select" ref={formCategoryRef}>
                <button
                  type="button"
                  className={`theme-select__trigger${formCategoryOpen ? ' is-open' : ''}`}
                  aria-haspopup="listbox"
                  aria-expanded={formCategoryOpen}
                  onClick={() => {
                    setFormCategoryOpen((open) => !open);
                    setFormRingTypeOpen(false);
                  }}
                >
                  <span>{formData.category || 'Select category'}</span>
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
                {formCategoryOpen && (
                  <ul className="theme-select__menu" role="listbox" aria-label="Collection / Category">
                    {categories.map((cat) => {
                      const active = formData.category === cat.name;
                      return (
                        <li key={cat._id || cat.name} role="option" aria-selected={active}>
                          <button
                            type="button"
                            className={`theme-select__option${active ? ' is-active' : ''}`}
                            onClick={() => {
                              applyCategoryToForm(cat.name);
                              setFormCategoryOpen(false);
                            }}
                          >
                            {cat.name}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <button
                type="button"
                className="product-add-category-toggle"
                onClick={() => setShowNewCategory((open) => !open)}
              >
                {showNewCategory ? 'Cancel new category' : '+ Add new category here'}
              </button>
            </div>
            {formIsRings && (
              <div className="form-group">
                <label>Ring Type</label>
                <div className="theme-select" ref={formRingTypeRef}>
                  <button
                    type="button"
                    className={`theme-select__trigger${formRingTypeOpen ? ' is-open' : ''}`}
                    aria-haspopup="listbox"
                    aria-expanded={formRingTypeOpen}
                    onClick={() => {
                      setFormRingTypeOpen((open) => !open);
                      setFormCategoryOpen(false);
                    }}
                  >
                    <span>{formData.ringType || 'Select ring type'}</span>
                    <ChevronDown size={16} aria-hidden="true" />
                  </button>
                  {formRingTypeOpen && (
                    <ul className="theme-select__menu" role="listbox" aria-label="Ring Type">
                      {RING_TYPES.map((type) => {
                        const active = formData.ringType === type;
                        return (
                          <li key={type} role="option" aria-selected={active}>
                            <button
                              type="button"
                              className={`theme-select__option${active ? ' is-active' : ''}`}
                              onClick={() => {
                                setFormData({ ...formData, ringType: type });
                                setFormRingTypeOpen(false);
                              }}
                            >
                              {type}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>

          {showNewCategory && (
            <div className="product-new-category">
              <p className="product-new-category__title">New category</p>
              <div className="form-row">
                <div className="form-group">
                  <label>Category Name <span className="required-star">*</span></label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Anklets"
                    value={newCategory.name}
                    onChange={(e) => setNewCategory((prev) => ({ ...prev, name: e.target.value }))}
                  />
                  <p className="form-hint">Only name is required.</p>
                </div>
                <div className="form-group">
                  <label>Menu name</label>
                  <input
                    type="text"
                    className="form-control"
                    list="product-menu-name-options"
                    placeholder="Type menu name, e.g. Kids Wear"
                    value={newCategory.menuName}
                    onChange={(e) =>
                      setNewCategory((prev) => ({ ...prev, menuName: e.target.value }))
                    }
                  />
                  <datalist id="product-menu-name-options">
                    {existingMenuNames.map((menu) => (
                      <option key={menu} value={menu} />
                    ))}
                  </datalist>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={creatingCategory}
                onClick={handleCreateCategoryInline}
              >
                {creatingCategory ? 'Adding…' : 'Create category & use it'}
              </button>
            </div>
          )}

          <div className="form-row">
            <div className="form-group">
              <label>Sale Price (₹)</label>
              <input
                type="number"
                className="form-control"
                placeholder="e.g. 2999 — blank-na MRP-e sale price"
                value={formData.discountPrice}
                onChange={(e) => setFormData({ ...formData, discountPrice: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>MRP Price (₹)</label>
              <input
                type="number"
                className="form-control"
                required
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group">
            <label>Stock (Pieces)</label>
            <input
              type="number"
              className="form-control"
              required
              value={formData.stock}
              onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label>Promotional Offer Tag</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. FESTIVE SPECIAL - ANTIQUE TEMPLE EDIT"
              value={formData.offerTag}
              onChange={(e) => setFormData({ ...formData, offerTag: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label htmlFor="look-product-ids">Shop the Look — product IDs</label>
            <input
              id="look-product-ids"
              type="text"
              className="form-control"
              placeholder="Comma-separated MongoDB product IDs"
              value={formData.lookProductIds}
              onChange={(e) => setFormData({ ...formData, lookProductIds: e.target.value })}
            />
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
              Optional. Paste other product <code>_id</code> values from this catalogue.
            </p>
          </div>

          <div className="form-group">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={Boolean(formData.isFeatured)}
                onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
              />
              <span>Mark as Best Seller</span>
            </label>
          </div>

          <div className="form-group">
            <label>Item Description & Craftsmanship</label>
            <textarea
              className="form-control"
              rows="3"
              required
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            ></textarea>
          </div>

          <div className="form-group">
            <label>Upload High-Res Photo</label>
            <div className="upload-dropzone" onClick={() => document.getElementById('jewelImageInput').click()}>
              <Upload size={24} className="upload-dropzone__icon--lg" />
              <div>{uploadingImage ? 'Uploading High-Res Photo...' : 'Click or Drag & Drop Antique Photo'}</div>
              <input id="jewelImageInput" type="file" accept="image/*" className="sr-only-file" onChange={handleImageUpload} />
            </div>
            {formData.images.length > 0 && (
              <div className="image-preview-grid">
                {formData.images.map((imgUrl, idx) => (
                  <img key={idx} src={imgUrl} alt="preview" className="preview-thumb" />
                ))}
              </div>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={closeProductModal}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editingProduct ? 'Save Changes' : 'Save Antique Piece'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Products;
