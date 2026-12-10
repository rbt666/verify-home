import { mkdtemp } from 'node:fs/promises';
import { LocalObjectStorageAdapter } from '../../apps/api/src/app/local-object-storage.js';
import { tmpdir } from 'node:os';
import { createApiHttpServer } from '../../apps/api/src/app/server.js';
import { readRuntimeConfig } from '../../apps/api/src/app/config.js';
import { ApiTokenScopeMissingError } from '../../apps/api/src/modules/auth/domain/errors.js';
const dir = await mkdtemp(`${tmpdir()}/web-preview-e2e-`);
const config = readRuntimeConfig({VERIFY_HOME_TRUST_USER_HEADER:'1',VERIFY_HOME_STORAGE_DIR:dir,VERIFY_HOME_PUBLIC_WEB_BASE_URL:'http://127.0.0.1:4088'});
const storage = new LocalObjectStorageAdapter({rootDir:dir, publicApiBaseUrl:'http://127.0.0.1:4088'});
const services = {objectStorage:storage,localStorage:storage,authService:{async verifyApiToken(token: string, options: {requiredScopes: string[]}) {
 if(token !== 'publish-test') throw new ApiTokenScopeMissingError(options.requiredScopes);
 return {id:'test-token',projectId:'test-project'};
}}};
createApiHttpServer(config, services as never).listen(4088,'127.0.0.1');
