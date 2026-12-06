// Equipment development branch: never use production or legacy provider.
window.CONFLUENCE_BACKEND_PROVIDER = 'neon';
window.CONFLUENCE_NEON = {
 environment: 'equipment-development',
 authBaseUrl: 'https://ep-square-mode-b4orpys8.neonauth.c-6.us-east-2.aws.neon.tech/neondb/auth',
 dataApiUrl: 'https://ep-square-mode-b4orpys8.apirest.c-6.us-east-2.aws.neon.tech/neondb/rest/v1'
};
sessionStorage.setItem('confluenceBackendProvider','neon');
