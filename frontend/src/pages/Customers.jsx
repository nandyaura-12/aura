import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchCustomers, updateCustomerStatusApi } from '../services/api';
import { toast } from '../lib/toast';
import { Search, User, ShieldAlert, CheckCircle } from 'lucide-react';
import { formatInr } from '../data/catalog';

const Customers = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [loading, setLoading] = useState(true);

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

  const loadCustomers = async () => {
    try {
      setLoading(true);
      const res = await fetchCustomers(search);
      setCustomers(res.data);
    } catch (err) {
      console.error('Error fetching customers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, [search]);

  const handleToggleStatus = async (id, currentStatus) => {
    const newStatus = currentStatus === 'Active' ? 'Blocked' : 'Active';
    try {
      await updateCustomerStatusApi(id, newStatus);
      toast.success(`Customer ${newStatus === 'Active' ? 'activated' : 'blocked'}`);
      loadCustomers();
    } catch (err) {
      toast.error('Error updating customer status: ' + (err.response?.data?.message || err.message));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manage Customers</h1>
          <p className="page-subtitle">View customer database, total spend, and account access</p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-box search-box--grow">
          <Search size={18} />
          <input
            type="text"
            placeholder="Search name, email or phone…"
            value={search}
            onChange={(e) => updateSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="card-table-wrapper admin-mobile-table-wrap">
        <div className="table-container">
          <table className="custom-table admin-mobile-table customers-table">
            <colgroup>
              <col style={{ width: '28%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '16%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Orders Placed</th>
                <th>Total Spent</th>
                <th>Status</th>
                <th className="th-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {customers.length > 0 ? (
                customers.map((cust) => (
                  <tr key={cust._id}>
                    <td data-label="Customer" data-span="full" data-hide-label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div className="avatar">{cust.name?.charAt(0)}</div>
                        <div>
                          <div style={{ fontWeight: '700' }}>{cust.name}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{cust.email}</div>
                        </div>
                      </div>
                    </td>
                    <td data-label="Phone">{cust.phone || 'N/A'}</td>
                    <td data-label="Orders" style={{ fontWeight: '600' }}>{cust.ordersCount || 0} orders</td>
                    <td data-label="Spent" style={{ fontWeight: '700', color: 'var(--primary-orange)' }}>
                      {formatInr(cust.totalSpent)}
                    </td>
                    <td data-label="Status">
                      <span className={`badge badge-${cust.status.toLowerCase()}`}>
                        {cust.status}
                      </span>
                    </td>
                    <td className="td-actions mobile-actions" data-label="Actions">
                      <button
                        className={`btn ${cust.status === 'Active' ? 'btn-danger' : 'btn-secondary'}`}
                        style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                        onClick={() => handleToggleStatus(cust._id, cust.status)}
                      >
                        {cust.status === 'Active' ? (
                          <>
                            <ShieldAlert size={14} /> Block
                          </>
                        ) : (
                          <>
                            <CheckCircle size={14} /> Unblock
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '2rem' }}>
                    {loading ? 'Loading customer records...' : 'No customers found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Customers;
