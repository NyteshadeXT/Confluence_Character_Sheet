// Keep preview deployments isolated from the live database. Only registered
// production aliases may use production; other hosts (including local testing)
// use the same UAT environment that passed acceptance testing.
const confluenceProductionHosts = new Set([
  'confluence-character.vercel.app',
  'confluence-character-aetheria4.vercel.app',
  'confluence-character-git-main-aetheria4.vercel.app'
]);
const confluenceIsProduction = confluenceProductionHosts.has(window.location.hostname.toLowerCase());
window.CONFLUENCE_BACKEND_PROVIDER = 'neon';
window.CONFLUENCE_NEON = confluenceIsProduction ? {
  environment: 'production',
  authBaseUrl: 'https://ep-fragrant-bird-b4mxh0oc.neonauth.c-6.us-east-2.aws.neon.tech/neondb/auth',
  dataApiUrl: 'https://ep-fragrant-bird-b4mxh0oc.apirest.c-6.us-east-2.aws.neon.tech/neondb/rest/v1'
} : {
  environment: 'uat',
  authBaseUrl: 'https://ep-patient-glitter-b4r3liqs.neonauth.c-6.us-east-2.aws.neon.tech/neondb/auth',
  dataApiUrl: 'https://ep-patient-glitter-b4r3liqs.apirest.c-6.us-east-2.aws.neon.tech/neondb/rest/v1'
};
