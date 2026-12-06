import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getStoredUser, USER_CHANGED_EVENT } from '../../data/userAuth';
import { loginPathWithRedirect } from '../../lib/requireStoreLogin';

/** Protects checkout routes — guests are sent to Sign in (Amazon-style). */
const RequireStoreUser = ({ children }) => {
  const location = useLocation();
  const [user, setUser] = useState(() => getStoredUser());

  useEffect(() => {
    const sync = () => setUser(getStoredUser());
    window.addEventListener(USER_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(USER_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  if (!user) {
    const redirect = `${location.pathname}${location.search || ''}`;
    return <Navigate to={loginPathWithRedirect(redirect)} replace />;
  }

  return children;
};

export default RequireStoreUser;
