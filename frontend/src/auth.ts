import Keycloak from 'keycloak-js';
const url=import.meta.env.VITE_KEYCLOAK_URL;
const realm=import.meta.env.VITE_KEYCLOAK_REALM;
const clientId=import.meta.env.VITE_KEYCLOAK_CLIENT_ID;
export const keycloak=(url&&realm&&clientId)?new Keycloak({url,realm,clientId}):null;
export async function initializeAuth(){if(!keycloak)return;await keycloak.init({onLoad:'login-required',checkLoginIframe:false,pkceMethod:'S256'});}
export async function authHeaders():Promise<Record<string,string>>{if(!keycloak)return {};if(keycloak.isTokenExpired(30))await keycloak.updateToken(30);return keycloak.token?{Authorization:`Bearer ${keycloak.token}`}:{ };}
