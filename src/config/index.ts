/**
 * SAP Public Cloud Configuration
 * Supports SSO (browser-based) authentication via Playwright
 */
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface SapConfig {
  url: string;
  client: string;
  authType: 'sso' | 'sso_browser' | 'basic' | 'oauth';
  username?: string;
  password?: string;
  allowWrite: boolean;
  language: string;
  browserProfileDir: string;
  browserHeadless: boolean;
  oauth?: {
    tokenUrl: string;
    clientId: string;
    clientSecret: string;
    scope?: string;
  };
}

export function getConfig(): SapConfig {
  const url = process.env.SAP_URL;
  const client = process.env.SAP_CLIENT || '100';
  const authType = (process.env.SAP_AUTH_TYPE || 'sso') as SapConfig['authType'];
  const username = process.env.SAP_USERNAME;
  const password = process.env.SAP_PASSWORD;
  const allowWrite = process.env.SAP_ALLOW_WRITE === '1';
  const language = process.env.SAP_LANGUAGE || 'EN';
  const browserProfileDir = process.env.SAP_BROWSER_PROFILE_DIR || path.join(process.env.HOME || process.env.USERPROFILE || '', '.adt_browser_profile');
  const browserHeadless = process.env.SAP_BROWSER_HEADLESS === 'true';

  if (!url) {
    throw new Error('SAP_URL environment variable is required');
  }

  if (authType === 'basic' && (!username || !password)) {
    throw new Error('SAP_USERNAME and SAP_PASSWORD required for basic auth');
  }

  return {
    url,
    client,
    authType,
    username,
    password,
    allowWrite,
    language,
    browserProfileDir,
    browserHeadless,
    oauth: process.env.SAP_OAUTH_TOKEN_URL ? {
      tokenUrl: process.env.SAP_OAUTH_TOKEN_URL,
      clientId: process.env.SAP_OAUTH_CLIENT_ID || '',
      clientSecret: process.env.SAP_OAUTH_CLIENT_SECRET || '',
      scope: process.env.SAP_OAUTH_SCOPE,
    } : undefined,
  };
}

export const OBJECT_TYPES = {
  CLAS: 'CLAS/OC',
  INTF: 'INTF/OI',
  DDLS: 'DDLS/DF',
  DCLS: 'DCLS/DL',
  BDEF: 'BDEF/BDO',
  SRVD: 'SRVD/SRV',
  TABL: 'TABL/DT',
  STRU: 'TABL/DS',
  DOMA: 'DOMA/DD',
  DTEL: 'DTEL/DD',
  FUGR: 'FUGR/FG',
  FUNC: 'FUGR/FF',
  PROG: 'PROG/PR',
  INCL: 'PROG/I',
  DEVC: 'DEVC/K',
  TRAN: 'TRAN/TR',
  AUTH: 'AUTH/AO',
  WDCO: 'WDCC/CO',
  WDVY: 'WDCC/VY',
  WDWD: 'WDCC/WD',
  SRVB: 'SRVB/SB',
  BDEF_IMPL: 'BDEF/BI',
} as const;

export type ObjectTypeKey = keyof typeof OBJECT_TYPES;
export type ObjectType = typeof OBJECT_TYPES[ObjectTypeKey];