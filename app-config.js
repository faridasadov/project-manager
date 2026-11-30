// Backend connection for the self-hosted (VPS) build: same origin as the app.
window.PROJECT_MANAGER_SUPABASE = {
  url: window.location.origin,
  anonKey: "public",
  redirectTo: window.location.origin + window.location.pathname.replace(/[^/]*$/, ""),
  primaryBackend: true,
  storageBucket: "project-attachments",
  mailFunction: "project-manager-mail"
};
