export const PORT = 3119;
// Lakebed's local server signs in ?lakebed_user=<name> without Google, always with the same ID
export const OWNER_ID = 'google:usr_dev_owner_c8cd3c642730';
export const pageFor = (user) => `http://localhost:${PORT}/${user ? `?lakebed_user=${user}` : ''}`;
