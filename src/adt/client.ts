/**
 * ADT Client for SAP Public Cloud
 * Handles SSO authentication via Playwright browser automation
 */
import axios, { AxiosInstance, AxiosRequestConfig, AxiosError } from 'axios';
import * as https from 'https';
import * as http from 'http';
import { SapConfig, ObjectType } from '../config/index.js';

interface AdtResponse<T = string> {
  data: T;
  status: number;
  headers: Record<string, string>;
}

export class AdtError extends Error {
  constructor(public message: string, public status?: number) {
    super(message);
    this.name = 'AdtError';
  }
}

export class AdtClient {
  public config: SapConfig;
  private axios: AxiosInstance;
  private csrfToken: string | null = null;
  private cookies: string | null = null;
  private loginState: 'idle' | 'pending' | 'done' | 'failed' = 'idle';
  private loginMessage = '';

  constructor(config: SapConfig) {
    this.config = config;
    this.axios = axios.create({
      httpsAgent: new https.Agent({
        rejectUnauthorized: false,
      }),
      timeout: 60000,
    });
  }

  /**
   * Get base URL for ADT requests
   */
  public getBaseUrl(): string {
    const url = new URL(this.config.url);
    return url.origin;
  }

  /**
   * Build full ADT URL with sap-client parameter
   */
  public buildUrl(path: string, params?: Record<string, string>): string {
    const base = this.getBaseUrl();
    const url = new URL(path, base);
    url.searchParams.set('sap-client', this.config.client);
    if (params) {
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    }
    return url.toString();
  }

  /**
   * Get object path
   */
  public getObjectPath(objectType: ObjectType, name: string): string {
    const paths: Record<string, string> = {
      'CLAS/OC': '/sap/bc/adt/oo/classes',
      'INTF/OI': '/sap/bc/adt/oo/interfaces',
      'DDLS/DF': '/sap/bc/adt/ddic/ddl/sources',
      'DCLS/DL': '/sap/bc/adt/acm/dcl/sources',
      'BDEF/BDO': '/sap/bc/adt/bo/behaviordefinitions',
      'SRVD/SRV': '/sap/bc/adt/ddic/srvd/sources',
      'TABL/DT': '/sap/bc/adt/ddic/tables',
      'TABL/DS': '/sap/bc/adt/ddic/structures',
    };

    const basePath = paths[objectType];
    if (!basePath) throw new AdtError(`Unsupported object type: ${objectType}`);

    return `${basePath}/${encodeURIComponent(name.toLowerCase())}`;
  }

  /**
   * Get authentication headers based on auth type
   */
  private async getAuthHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = {};

    switch (this.config.authType) {
      case 'basic':
        if (!this.config.username || !this.config.password) {
          throw new AdtError('Basic auth requires username and password');
        }
        const auth = Buffer.from(`${this.config.username}:${this.config.password}`).toString('base64');
        headers['Authorization'] = `Basic ${auth}`;
        break;

      case 'oauth':
        if (this.config.oauth) {
          const token = await this.getOAuthToken();
          headers['Authorization'] = `Bearer ${token}`;
        }
        break;

      case 'sso':
      case 'sso_browser':
        // SSO uses cookies (MYSAPSSO2 ticket) - no Authorization header
        break;
    }

    return headers;
  }

  /**
   * Get OAuth token
   */
  private async getOAuthToken(): Promise<string> {
    if (!this.config.oauth) throw new AdtError('OAuth not configured');

    const { tokenUrl, clientId, clientSecret, scope } = this.config.oauth;
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const response = await axios.post(
      tokenUrl,
      new URLSearchParams({ grant_type: 'client_credentials', ...(scope && { scope }) }),
      {
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        httpsAgent: new https.Agent({ rejectUnauthorized: false }),
      }
    );

    return response.data.access_token;
  }

  /**
   * Ensure CSRF token is fetched
   */
  private async ensureCsrfToken(): Promise<void> {
    if (this.csrfToken) return;

    const url = this.buildUrl('/sap/bc/adt/discovery');
    const headers = {
      ...await this.getAuthHeaders(),
      'X-CSRF-Token': 'Fetch',
      'Accept': 'application/atomsvc+xml',
    };

    if (this.cookies) (headers as Record<string, string>)['Cookie'] = this.cookies;

    const response = await this.axios.get(url, { headers });
    const token = response.headers['x-csrf-token'];

    if (token && token.toLowerCase() !== 'required') {
      this.csrfToken = token;
    }

    // Store cookies
    const setCookie = response.headers['set-cookie'];
    if (setCookie) {
      this.cookies = setCookie.join('; ');
    }
  }

  /**
   * Make ADT request with proper authentication
   */
  async request<T = string>(method: string, path: string, params?: Record<string, string>, data?: any, extraHeaders?: Record<string, string>, stateful = false): Promise<AdtResponse<T>> {
    const url = this.buildUrl(path, params);
    const headers: Record<string, string> = {
      ...await this.getAuthHeaders(),
      ...extraHeaders,
    };

    if (this.cookies) (headers as Record<string, string>)['Cookie'] = this.cookies;

    if (stateful) {
      headers['X-sap-adt-sessiontype'] = 'stateful';
    }

    // Add CSRF for mutating requests
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(method.toUpperCase())) {
      await this.ensureCsrfToken();
      if (this.csrfToken) {
        headers['X-CSRF-Token'] = this.csrfToken;
      }
    }

    const config: AxiosRequestConfig = {
      method: method.toUpperCase(),
      url,
      headers,
      timeout: 60000,
    };

    if (data) config.data = data;

    try {
      const response = await this.axios.request<T>(config);

      // Update cookies
      const setCookie = response.headers['set-cookie'];
      if (setCookie) {
        this.cookies = setCookie.join('; ');
      }

      return {
        data: response.data,
        status: response.status,
        headers: response.headers as Record<string, string>,
      };
    } catch (error) {
      const axiosError = error as AxiosError;

      // Handle CSRF token expiration
      if (axiosError.response?.status === 403 &&
          typeof axiosError.response?.data === 'string' &&
          axiosError.response.data.includes('CSRF')) {
        this.csrfToken = null;
        await this.ensureCsrfToken();
        if (this.csrfToken) {
          headers['X-CSRF-Token'] = this.csrfToken;
          const retry = await this.axios.request<T>(config);
          return {
            data: retry.data,
            status: retry.status,
            headers: retry.headers as Record<string, string>,
          };
        }
      }

      // Handle session expiration
      const contentType = axiosError.response?.headers?.['content-type'];
      const responseData = axiosError.response?.data;
      if (axiosError.response?.status === 401 ||
          (typeof contentType === 'string' && contentType.includes('html') &&
           typeof responseData === 'string' && responseData.includes('SAMLRequest'))) {
        this.loginState = 'idle';
        this.loginMessage = 'Session expired';
        throw new AdtError('Session expired. Run login_browser again.', 401);
      }

      throw new AdtError(
        `ADT request failed: ${axiosError.message}`,
        axiosError.response?.status
      );
    }
  }

  /**
   * Check ADT connection
   */
  async checkConnection(): Promise<{
    connected: boolean;
    message: string;
    authType: string;
    writeEnabled: boolean;
    httpStatus?: number;
  }> {
    try {
      const response = await this.request('GET', '/sap/bc/adt/discovery', undefined, undefined, {
        'Accept': 'application/atomsvc+xml',
      });

      return {
        connected: true,
        message: 'Connected to ADT',
        authType: this.config.authType,
        writeEnabled: this.config.allowWrite,
        httpStatus: response.status,
      };
    } catch (error) {
      const adtError = error as AdtError;
      return {
        connected: false,
        message: adtError.message,
        authType: this.config.authType,
        writeEnabled: this.config.allowWrite,
        httpStatus: adtError.status,
      };
    }
  }

  /**
   * Search repository objects
   */
  async search(query: string, objectType?: ObjectType, maxResults = 50): Promise<Array<{
    name: string;
    type: string;
    uri: string;
    packageName: string;
    description: string;
  }>> {
    const params: Record<string, string> = {
      operation: 'quickSearch',
      query,
      maxResults: String(maxResults),
    };

    if (objectType) {
      params.objectType = objectType.split('/')[0];
    }

    const response = await this.request('GET', '/sap/bc/adt/repository/informationsystem/search', params);
    return this.parseSearchResults(response.data);
  }

  /**
   * Parse search results XML
   */
  private parseSearchResults(xml: string): Array<{
    name: string;
    type: string;
    uri: string;
    packageName: string;
    description: string;
  }> {
    const results: Array<{
      name: string;
      type: string;
      uri: string;
      packageName: string;
      description: string;
    }> = [];

    // ADT search returns objectReference elements with adtcore: prefixed attributes
    // Attributes can be in any order, so extract each individually
    const objectRefRegex = /<adtcore:objectReference([^>]*)\/>/g;
    let match;
    while ((match = objectRefRegex.exec(xml)) !== null) {
      const attrs = match[1];

      const getAttr = (attrName: string): string => {
        const attrRegex = new RegExp(`adtcore:${attrName}="([^"]*)"`);
        const attrMatch = attrs.match(attrRegex);
        return attrMatch ? attrMatch[1] : '';
      };

      const name = getAttr('name');
      const type = getAttr('type');
      const uri = getAttr('uri');
      const packageName = getAttr('packageName');
      const description = getAttr('description');

      if (name) {
        results.push({ name, type, uri, packageName, description });
      }
    }

    return results;
  }

  /**
   * Get object source code
   */
  async getSource(objectType: ObjectType, name: string): Promise<string> {
    const objPath = this.getObjectPath(objectType, name);
    const response = await this.request('GET', `${objPath}/source/main`, undefined, undefined, {
      'Accept': 'text/plain',
    });
    return response.data;
  }

  /**
   * Run syntax check
   */
  async syntaxCheck(objectType: ObjectType, name: string): Promise<{
    ok: boolean;
    messages: Array<{ type: string; text: string; uri: string }>;
  }> {
    const objPath = this.getObjectPath(objectType, name);
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<chkrun:checkObjectList xmlns:chkrun="http://www.sap.com/adt/checkrun" xmlns:adtcore="http://www.sap.com/adt/core">
  <chkrun:checkObject adtcore:uri="${objPath}/source/main" chkrun:version="active"/>
</chkrun:checkObjectList>`;

    const response = await this.request('POST', '/sap/bc/adt/checkruns',
      { reporters: 'abapCheckRun' },
      body,
      {
        'Content-Type': 'application/vnd.sap.adt.checkobjects+xml',
        'Accept': 'application/vnd.sap.adt.checkmessages+xml',
      }
    );

    return this.parseCheckResults(response.data);
  }

  private parseCheckResults(xml: string): { ok: boolean; messages: Array<{ type: string; text: string; uri: string }> } {
    const messages: Array<{ type: string; text: string; uri: string }> = [];
    const regex = /<checkMessage[^>]*\stype="([^"]*)"[^>]*\sshortText="([^"]*)"[^>]*\suri="([^"]*)"[^>]*\/>/g;
    let match;
    while ((match = regex.exec(xml)) !== null) {
      messages.push({
        type: match[1],
        text: match[2],
        uri: match[3],
      });
    }

    const hasError = messages.some(m => ['E', 'A', 'X'].includes(m.type));
    return { ok: !hasError, messages };
  }

  /**
   * Get login state
   */
  getLoginState(): { state: string; message: string } {
    return { state: this.loginState, message: this.loginMessage };
  }

  /**
   * Browser-based SSO login using Playwright
   */
  async loginBrowser(headless: boolean = false, userDataDir?: string): Promise<{
    started: boolean;
    loginUrl: string;
    message: string;
  }> {
    if (this.config.authType !== 'sso' && this.config.authType !== 'sso_browser') {
      throw new AdtError(`Browser login only works with SAP_AUTH_TYPE=sso or sso_browser (current: ${this.config.authType})`);
    }

    const profileDir = userDataDir || this.config.browserProfileDir;

    this.loginState = 'pending';
    this.loginMessage = 'Waiting for browser login...';

    const listener = new TicketListener(this.getBaseUrl());
    await listener.ready();
    const loginUrl = listener.url;

    // Perform browser login and wait for completion
    await this.performBrowserLogin(profileDir, headless, loginUrl, listener);

    return {
      started: true,
      loginUrl,
      message: `Browser login completed. Profile: ${profileDir}.`,
    };
  }

  private async performBrowserLogin(profileDir: string, headless: boolean, loginUrl: string, listener: TicketListener): Promise<void> {
    try {
      const { chromium } = await import('playwright');

      let browser;
      let page;

      if (profileDir) {
        const context = await chromium.launchPersistentContext(profileDir, {
          channel: 'chrome',
          headless,
          args: ['--disable-blink-features=AutomationControlled'],
        });
        page = context.pages()[0] || await context.newPage();
        browser = context;
      } else {
        browser = await chromium.launch({ channel: 'chrome', headless });
        const context = await browser.newContext();
        page = await context.newPage();
      }

      console.log(`Opening browser for login: ${loginUrl}`);
      await page.goto(loginUrl, { waitUntil: 'networkidle', timeout: 180000 });
      await page.waitForURL('**/adt/redirect*', { timeout: 180000, waitUntil: 'domcontentloaded' });

      const finalUrl = page.url();
      console.log(`Login complete, redirect URL: ${finalUrl}`);

      const url = new URL(finalUrl);
      const ticket = url.searchParams.get('reentrance-ticket');

      if (!ticket) throw new AdtError('No reentrance ticket in redirect URL');

      // Get all cookies
      let cookies: any[] = [];
      if (profileDir) {
        // For persistent context, browser is actually a BrowserContext
        cookies = await (browser as any).cookies();
      } else {
        const context = (browser as any).contexts ? (browser as any).contexts()[0] || await (browser as any).newContext() : await (browser as any).newContext();
        cookies = await context.cookies();
      }

      if (profileDir) {
        await browser.close();
      } else {
        await browser.close();
      }

      // Install ticket and cookies
      this.installTicket(ticket);
      for (const cookie of cookies) {
        this.cookies = (this.cookies ? this.cookies + '; ' : '') + `${cookie.name}=${cookie.value}`;
      }

      this.loginState = 'done';
      this.loginMessage = 'Browser login completed with full session';
    } catch (error) {
      this.loginState = 'failed';
      this.loginMessage = error instanceof Error ? error.message : String(error);
    }
  }

  private installTicket(ticket: string): void {
    const url = new URL(this.config.url);
    const secure = url.protocol === 'https:';
    const host = url.hostname;

    this.cookies = `MYSAPSSO2=${encodeURIComponent(ticket)}; domain=${host}; path=/; ${secure ? 'secure; ' : ''}SameSite=None` +
      (this.cookies ? '; ' + this.cookies : '');
  }

  /**
   * List package contents
   */
  async listPackage(packageName: string): Promise<Array<{
    type: string;
    name: string;
    uri: string;
    description: string;
  }>> {
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<adtcore:objectReferences xmlns:adtcore="http://www.sap.com/adt/core">
  <adtcore:objectReference adtcore:uri="/sap/bc/adt/repository/nodestructure" adtcore:name="${packageName}"/>
</adtcore:objectReferences>`;

    const response = await this.request('POST', '/sap/bc/adt/repository/nodestructure',
      { parent_type: 'DEVC/K', parent_name: packageName.toUpperCase(), withShortDescriptions: 'true' },
      undefined,
      { 'Content-Type': 'application/xml', 'Accept': 'application/vnd.sap.as+xml' }
    );

    return this.parsePackageResults(response.data);
  }

  private parsePackageResults(xml: string): Array<{ type: string; name: string; uri: string; description: string }> {
    const results: Array<{ type: string; name: string; uri: string; description: string }> = [];
    const regex = /<SEU_ADT_REPOSITORY_OBJ_NODE[^>]*>([\s\S]*?)<\/SEU_ADT_REPOSITORY_OBJ_NODE>/g;
    let match;
    while ((match = regex.exec(xml)) !== null) {
      const content = match[1];
      const type = this.extractXml(content, 'OBJECT_TYPE');
      const name = this.extractXml(content, 'OBJECT_NAME');
      const uri = this.extractXml(content, 'OBJECT_URI');
      const description = this.extractXml(content, 'DESCRIPTION');
      if (name) results.push({ type: type || '', name, uri: uri || '', description: description || '' });
    }
    return results;
  }

  private extractXml(content: string, tag: string): string | null {
    const regex = new RegExp(`<${tag}>([^<]*)</${tag}>`);
    const match = content.match(regex);
    return match ? match[1] : null;
  }

  // Lock management
  async lockObject(objUrl: string): Promise<{ handle: string; corrnr?: string; corrNr?: string }> {
    const response = await this.request('POST', objUrl,
      { _action: 'LOCK', accessMode: 'MODIFY' },
      undefined,
      { Accept: 'application/vnd.sap.as+xml;charset=UTF-8;dataname=com.sap.adt.lock.result;q=0.9, application/vnd.sap.as+xml;charset=UTF-8;dataname=com.sap.adt.lock.result2;q=0.8' },
      true
    );

    const handleMatch = response.data.match(/<LOCK_HANDLE>([^<]*)<\/LOCK_HANDLE>/);
    const corrnrMatch = response.data.match(/<CORRNR>([^<]*)<\/CORRNR>/);

    if (!handleMatch) throw new Error('Lock response contained no lock handle');
    return { handle: handleMatch[1], corrnr: corrnrMatch?.[1] };
  }

  async unlockObject(objUrl: string, handle: string): Promise<void> {
    await this.request('POST', objUrl, { _action: 'UNLOCK', lockHandle: handle }, undefined, {}, true);
  }

  // Activation results parsing
  parseActivationResults(xml: string): string[] {
    const messages: string[] = [];
    const regex = /<msg[^>]*>([\s\S]*?)<\/msg>/g;
    let match;
    while ((match = regex.exec(xml)) !== null) {
      const txtMatch = match[1].match(/<txt>([^<]*)<\/txt>/g);
      if (txtMatch) {
        messages.push(txtMatch.map(m => m.replace(/<\/?txt>/g, '')).join(' '));
      }
    }
    return messages.filter(m => m);
  }

  // Where-used parsing
  parseWhereUsed(xml: string): Array<{ name: string; type: string; packageName: string; description: string }> {
    const results: Array<{ name: string; type: string; packageName: string; description: string }> = [];
    const regex = /<objectReference[^>]*\sname="([^"]*)"[^>]*\stype="([^"]*)"[^>]*\suri="([^"]*)"[^>]*\spackageName="([^"]*)"[^>]*\sdescription="([^"]*)"[^>]*\/>/g;
    let match;
    while ((match = regex.exec(xml)) !== null) {
      results.push({
        name: match[1],
        type: match[2],
        packageName: match[4],
        description: match[5],
      });
    }
    return results;
  }

  // Get type info
  async getTypeInfo(typeName: string): Promise<string> {
    const response = await this.request('GET', `/sap/bc/adt/ddic/types/${encodeURIComponent(typeName.toLowerCase())}`,
      undefined, undefined, { Accept: 'application/xml' });
    return response.data;
  }

  // Get where used
  async getWhereUsed(objectName: string, objectType: ObjectType): Promise<Array<{ name: string; type: string; packageName: string; description: string }>> {
    const params = { object_name: objectName, object_type: objectType.split('/')[0] };
    const response = await this.request('GET', '/sap/bc/adt/repository/informationsystem/whereused', params);
    return this.parseWhereUsed(response.data);
  }

  // Create object
  async createObject(objectType: ObjectType, name: string, description: string, packageName: string, transport?: string, responsible?: string): Promise<any> {
    const full = objectType;
    const who = responsible || this.config.username || '';
    const ns = 'xmlns:adtcore="http://www.sap.com/adt/core"';
    const common = `adtcore:description="${description}" adtcore:language="EN" adtcore:name="${name.toUpperCase()}" adtcore:type="${full}" adtcore:masterLanguage="EN" adtcore:responsible="${who.toUpperCase()}"`;
    const pkg = `<adtcore:packageRef adtcore:name="${packageName.toUpperCase()}"/>`;

    let body: string;
    let ctype: string;

    if (full === 'CLAS/OC') {
      body = `<class:abapClass xmlns:class="http://www.sap.com/adt/oo/classes" ${ns} ${common} class:final="true" class:visibility="public">${pkg}</class:abapClass>`;
      ctype = 'application/vnd.sap.adt.oo.classes.v4+xml';
    } else if (full === 'INTF/OI') {
      body = `<intf:abapInterface xmlns:intf="http://www.sap.com/adt/oo/interfaces" ${ns} ${common}>${pkg}</intf:abapInterface>`;
      ctype = 'application/vnd.sap.adt.oo.interfaces.v5+xml';
    } else if (full === 'DDLS/DF') {
      body = `<ddl:ddlSource xmlns:ddl="http://www.sap.com/adt/ddic/ddlsources" ${ns} ${common}>${pkg}</ddl:ddlSource>`;
      ctype = 'application/vnd.sap.adt.ddlSource+xml';
    } else {
      throw new Error(`createObject supports CLAS, INTF, DDLS only`);
    }

    const params = transport ? { corrNr: transport } : undefined;
    const response = await this.request('POST', this.getObjectPath(full, name).replace('/source/main', '').replace(`/${name.toLowerCase()}`, ''), params, `<?xml version="1.0" encoding="UTF-8"?>${body}`, {
      'Content-Type': ctype,
      'Accept': '*/*',
    });

    return { created: true, object: `${full} ${name.toUpperCase()}`, package: packageName.toUpperCase(), transport };
  }

  // Update source
  async updateSource(objectType: ObjectType, name: string, source: string, transport?: string): Promise<any> {
    const objPath = this.getObjectPath(objectType, name);
    const handle = await this.lockObject(objPath);
    const used = transport || handle.corrnr;

    try {
      const params = { lockHandle: handle.handle };
      if (used) (params as Record<string, string>).corrNr = used;

      await this.request('PUT', `${objPath}/source/main`, params, source, {
        'Content-Type': 'text/plain; charset=utf-8',
      }, true);

      return { updated: true, object: `${objectType} ${name.toUpperCase()}`, transport: used };
    } finally {
      await this.unlockObject(objPath, handle.handle);
    }
  }

  // Activate objects
  async activateObjects(objects: Array<{ type: ObjectType; name: string }>, transport?: string): Promise<any> {
    const refs = objects.map(o => {
      const path = this.getObjectPath(o.type, o.name);
      return `<adtcore:objectReference adtcore:uri="${path}" adtcore:name="${o.name.toUpperCase()}"/>`;
    }).join('');

    const body = `<?xml version="1.0" encoding="UTF-8"?><adtcore:objectReferences xmlns:adtcore="http://www.sap.com/adt/core">${refs}</adtcore:objectReferences>`;

    const response = await this.request('POST', '/sap/bc/adt/activation',
      { method: 'activate', preauditRequested: 'true', ...(transport && { corrNr: transport }) },
      body,
      { 'Content-Type': 'application/xml', 'Accept': 'application/xml' }
    );

    return { activated: true, messages: this.parseActivationResults(response.data) };
  }

  // Delete object
  async deleteObject(objectType: ObjectType, name: string, transport?: string): Promise<any> {
    const objPath = this.getObjectPath(objectType, name);
    const handle = await this.lockObject(objPath);
    const used = transport || handle.corrnr;

    try {
      const params = { lockHandle: handle.handle };
      if (used) (params as Record<string, string>).corrNr = used;

      await this.request('DELETE', objPath, params, undefined, {}, true);
      return { deleted: true, object: `${objectType} ${name.toUpperCase()}`, transport: used };
    } finally {
      await this.unlockObject(objPath, handle.handle);
    }
  }
}

/**
 * Ticket Listener for SSO reentrance ticket
 */
class TicketListener {
  public url: string = '';
  private params: Record<string, string> | null = null;
  private done = false;
  private server: http.Server;
  private readyPromise: Promise<void>;

  constructor(baseUrl: string) {
    this.server = http.createServer((req, res) => {
      const url = new URL(req.url || '', `http://localhost`);
      if (url.pathname === '/adt/redirect') {
        this.params = Object.fromEntries(url.searchParams);
        this.done = true;
        this.server.close();
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('Login received. You can close this window.');
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });

    this.readyPromise = new Promise<void>((resolve) => {
      this.server.listen(0, '127.0.0.1', () => {
        const port = (this.server.address() as any).port;
        const redirect = `http://localhost:${port}/adt/redirect`;
        this.url = `${baseUrl}/sap/bc/adt/core/http/reentranceticket?${new URLSearchParams({ 'redirect-url': redirect })}`;
        resolve();
      });
    });
  }

  async ready(): Promise<void> {
    await this.readyPromise;
  }

  async wait(timeout = 300000): Promise<string> {
    const start = Date.now();
    while (!this.done && Date.now() - start < timeout) {
      await new Promise(r => setTimeout(r, 100));
    }
    if (!this.done) throw new AdtError('Timed out waiting for browser login');
    const ticket = this.params?.['reentrance-ticket'];
    if (!ticket) throw new AdtError('No reentrance ticket received');
    return ticket;
  }
}