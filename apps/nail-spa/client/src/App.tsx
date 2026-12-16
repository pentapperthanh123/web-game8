import React, { useEffect } from 'react';
import { CLIENT_QUERY } from '@shared/protocol';
import { attachQaGlobal } from './core/qaTelemetry';
import { ClientApp } from './ui/ClientApp';

function readFlag(params: URLSearchParams, name: string): boolean {
  return params.get(name) === CLIENT_QUERY.ON;
}

const params = new URLSearchParams(window.location.search);
const IS_EMBEDDED = readFlag(params, CLIENT_QUERY.EMBED);
const IS_QA = readFlag(params, CLIENT_QUERY.QA);

/** Game client: the 9:16 live stage for OBS / TikTok LIVE Studio (the admin lives on its own port). */
export const App: React.FC = () => {
  useEffect(() => attachQaGlobal(), []);
  return <ClientApp isEmbedded={IS_EMBEDDED} isQa={IS_QA} />;
};
