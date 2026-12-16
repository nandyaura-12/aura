import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getCustomerToken, getStoredUser, USER_CHANGED_EVENT } from '../../data/userAuth';
import { loginPathWithRedirect } from '../../lib/requireStoreLogin';

const hasStoreSession = () => Boolean(getStoredUser() && getCustomerToken());

/** Protects checkout routes — requires profile + customer API token. */
const RequireStoreUser = ({ children }) => {
  const location = useLocation();
  const [authed, setAuthed] = useState(() => hasStoreSession());

  useEffect(() => {
    const sync = () => setAuthed(hasStoreSession());
    window.addEventListener(USER_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(USER_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  if (!authed) {
    const redirect = `${location.pathname}${location.search || ''}`;
    return <Navigate to={loginPathWithRedirect(redirect)} replace />;
  }

  return children;
};

export default RequireStoreUser;
