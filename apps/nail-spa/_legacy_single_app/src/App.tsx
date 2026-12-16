import React, { useEffect } from 'react';
import { attachQaGlobal } from './core/qaTelemetry';
import { ROUTE_PARAMS, ROUTE_PATHS } from './constants/stage';
import { AdminApp } from './ui/AdminApp';
import { MirrorApp } from './ui/MirrorApp';

function isAdminRoute(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (params.get(ROUTE_PARAMS.MIRROR) === ROUTE_PARAMS.MIRROR_ON) return false;
  if (params.get(ROUTE_PARAMS.ADMIN) === ROUTE_PARAMS.ADMIN_ON) return true;
  const normalizedPath = window.location.pathname.replace(/\/+$/, '') || ROUTE_PATHS.PREVIEW;
  return normalizedPath === ROUTE_PATHS.ADMIN;
}

export const App: React.FC = () => {
  useEffect(() => attachQaGlobal(), []);
  return isAdminRoute() ? <AdminApp /> : <MirrorApp />;
};
