// UAT-only Neon configuration. Restore production configuration before merging.
window.CONFLUENCE_BACKEND_PROVIDER = 'neon';
window.CONFLUENCE_NEON = {
 environment: 'uat',
 authBaseUrl: 'https://ep-patient-glitter-b4r3liqs.neonauth.c-6.us-east-2.aws.neon.tech/neondb/auth',
 dataApiUrl: 'https://ep-patient-glitter-b4r3liqs.apirest.c-6.us-east-2.aws.neon.tech/neondb/rest/v1'
};
