// Production: the API deployed on Render (see render.yaml at the root of the repository).
// If the Render service gets another name, change both URLs here.
export const environment = {
  production: true,
  apiUrl: 'https://mesnia-api.onrender.com/api',
  legalUrl: 'https://mesnia-api.onrender.com/legal',
  // Set to true once the Firebase files are in place (see PUSH-SETUP.md): the app crashes otherwise
  push: { android: false, ios: false }
};
